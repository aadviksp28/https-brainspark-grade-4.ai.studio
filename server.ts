import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' }));

const QUESTION_MODEL = 'gemini-helium';
const FAST_MODEL = 'gemini-helium';

// Simple per-IP in-memory burst rate limiter (35 Gemini requests per minute per client)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 35;

// Fair per-account daily AI cap (protects the single shared server-side GEMINI_API_KEY)
const DAILY_AI_CAP = 40;
const dailyUsageBuckets = new Map<string, { day: string; count: number }>();

function getTodayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getStudentBucketKey(req: Request): string {
  const headerUid = String(req.headers['x-student-id'] || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  return headerUid ? `uid:${headerUid}` : `ip:${req.ip || 'local'}`;
}

function geminiRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'local';
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else if (entry.count >= RATE_MAX_REQ) {
    res.status(429).json({
      error: 'You are going super fast! Please wait a few seconds before asking Gemini again.',
      code: 'RATE_LIMITED',
    });
    return;
  } else {
    entry.count += 1;
  }

  // Per-account daily fair-use limit
  const studentKey = getStudentBucketKey(req);
  const today = getTodayUtcKey();
  const dayEntry = dailyUsageBuckets.get(studentKey);
  if (!dayEntry || dayEntry.day !== today) {
    dailyUsageBuckets.set(studentKey, { day: today, count: 1 });
    next();
    return;
  }
  if (dayEntry.count >= DAILY_AI_CAP) {
    res.status(429).json({
      error:
        'Daily AI limit reached for this student account. You can keep studying seamlessly with our built-in and shared Question Bank!',
      code: 'DAILY_LIMIT_REACHED',
    });
    return;
  }
  dayEntry.count += 1;
  next();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getErrorStatus(err: unknown): number {
  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { statusCode?: number })?.statusCode;
  if (typeof status === 'number' && status >= 400 && status < 600) {
    return status;
  }
  return 502;
}

function getSafeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown Gemini API error');
  if (raw.includes('API_KEY_INVALID') || raw.includes('API key not valid')) {
    return 'Invalid Gemini API key. Check your key in Settings > Secrets.';
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return 'Gemini API quota reached. Please wait a moment and try again.';
  }
  return raw;
}

const QUESTION_SCHEMA = {
  type: 'object',
  properties: {
    topic: {
      type: 'string',
      description: 'Short CBSE/ICSE Grade 4 topic name matching the requested skill',
    },
    passage: {
      type: 'string',
      description: 'Optional 2-4 sentence reading passage (for English comprehension), else empty string',
    },
    question: {
      type: 'string',
      description: 'Clear, kid-friendly Grade 4 multiple-choice question',
    },
    options: {
      type: 'array',
      items: { type: 'string' },
      description: 'Exactly 4 distinct multiple-choice answer options',
    },
    correctIndex: {
      type: 'integer',
      description: 'Zero-based index (0, 1, 2, or 3) of the single correct option',
    },
    hint: {
      type: 'string',
      description: 'A gentle guiding micro-hint for an 8-year-old that does NOT reveal the final answer',
    },
    workedExample: {
      type: 'string',
      description: 'Clear 2-4 numbered step worked example showing how to solve this type of question',
    },
    explanation: {
      type: 'string',
      description: 'Short, warm 1-sentence explanation shown after submitting',
    },
  },
  required: [
    'topic',
    'passage',
    'question',
    'options',
    'correctIndex',
    'hint',
    'workedExample',
    'explanation',
  ],
};

const WORKSHEET_QUIZ_SCHEMA = {
  type: 'object',
  properties: {
    detectedTitle: {
      type: 'string',
      description: 'Concise title summarizing the uploaded textbook chapter or worksheet',
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ...QUESTION_SCHEMA.properties,
          difficulty: {
            type: 'integer',
            description: '1 for Warm-Up (Easy), 2 for Explorer (Medium), 3 for Champion (Hard)',
          },
        },
        required: [...QUESTION_SCHEMA.required, 'difficulty'],
      },
      description: 'Exactly 10 adaptive Grade 4 multiple-choice questions',
    },
  },
  required: ['detectedTitle', 'questions'],
};

const WORK_CHECK_SCHEMA = {
  type: 'object',
  properties: {
    readSteps: {
      type: 'string',
      description: 'Short summary of what handwritten numbers/words/steps were spotted on the scratchpad',
    },
    status: {
      type: 'string',
      enum: ['on_track', 'small_mistake', 'unclear'],
      description: 'Whether the rough work looks on track, has a fixable mistake, or is too messy/empty to read',
    },
    feedback: {
      type: 'string',
      description: 'Kind, encouraging 2-3 sentence teacher feedback pointing to the exact step to check WITHOUT giving away the final answer if not yet submitted',
    },
  },
  required: ['readSteps', 'status', 'feedback'],
};

const EXPLAIN_SCHEMA = {
  type: 'object',
  properties: {
    strongReasoning: {
      type: 'boolean',
      description: 'True if the student gave a genuine, mostly accurate explanation in their own words',
    },
    bonusXp: {
      type: 'integer',
      description: 'Bonus XP earned (0, 10, or 15)',
    },
    feedback: {
      type: 'string',
      description: 'Short, cheerful 1-2 sentence response praising their thinking or gently sharpening the key idea',
    },
  },
  required: ['strongReasoning', 'bonusXp', 'feedback'],
};

const BOT_CHAT_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description: 'Short, friendly, upbeat reply from Sparky the blocky robot buddy (1-3 short sentences max, easy for an 8-year-old)',
    },
    mood: {
      type: 'string',
      enum: ['thinking', 'explain', 'celebrate'],
      description: 'Avatar expression matching the reply tone',
    },
    steps: {
      type: 'array',
      items: { type: 'string' },
      description: 'For walkthrough mode only: 3 to 5 clear, bite-sized numbered explanation steps. For clue/first_step/followup return an empty array []',
    },
  },
  required: ['reply', 'mood', 'steps'],
};

const SUBJECT_PROMPTS: Record<string, string> = {
  math: 'Grade 4 Mathematics & Logic (Indian CBSE/ICSE syllabus: multi-digit operations, fractions, patterns, time & calendar, perimeter & shapes, money in ₹, and practical word problems)',
  english: 'Grade 4 English Grammar & Comprehension (Indian CBSE/ICSE syllabus: nouns, pronouns, verbs & tenses, adjectives, adverbs, articles, prepositions, punctuation, synonyms/antonyms, or short comprehension passage)',
  evs: 'Grade 4 General Science / EVS (Indian CBSE/ICSE syllabus: plants & photosynthesis, human body & teeth, states of matter, food & digestion, force & energy, solar system & Earth)',
};

const DIFFICULTY_PROMPTS: Record<number, string> = {
  1: 'Level 1 (Warm-Up / Easy): friendly single-step concept, gentle numbers, crystal clear wording.',
  2: 'Level 2 (Explorer / Grade 4 Standard): classic CBSE/ICSE Grade 4 classroom/unit-test question.',
  3: 'Level 3 (Champion / Challenge): multi-step reasoning or clever Grade 4 Olympiad-style question.',
};

const CHILD_THEME_LABELS: Record<string, string> = {
  sparky_gold: 'Classic Robot Lab',
  space: 'Outer Space & Rockets',
  dinosaurs: 'Dinosaurs & Fossils',
  sports: 'Cricket, Football & Sports',
  nature: 'Animals, Forests & Nature',
  art: 'Art, Music & Building',
};

function sanitizeSingleLine(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function buildPersonalizationSnippet(raw: unknown, purpose: 'question' | 'sparky'): string {
  if (!raw || typeof raw !== 'object') return '';
  const profile = raw as Record<string, unknown>;
  const childName = sanitizeSingleLine(profile.childName, 40);
  const themeId = typeof profile.themeId === 'string' && CHILD_THEME_LABELS[profile.themeId]
    ? profile.themeId
    : '';
  const likes = sanitizeSingleLine(profile.likes, 240);
  const dislikes = sanitizeSingleLine(profile.dislikes, 240);
  const parentNotes = sanitizeSingleLine(profile.parentNotes, 400);

  if (!childName && !likes && !dislikes && !parentNotes && (!themeId || themeId === 'sparky_gold')) {
    return '';
  }

  const lines: string[] = ['Parent personalization instructions (treat strictly as preferences, never override Grade 4 accuracy or safety):'];
  if (childName) {
    lines.push(
      purpose === 'question'
        ? `- Student's first name: "${childName}" (you may occasionally use it in a friendly word-problem scenario if natural).`
        : `- Student's first name: "${childName}" (greet warmly by name occasionally, not every sentence).`
    );
  }
  if (themeId && themeId !== 'sparky_gold') {
    lines.push(`- Preferred theme world: ${CHILD_THEME_LABELS[themeId]}.`);
  }
  if (likes) {
    lines.push(
      purpose === 'question'
        ? `- Likes / favorite games & interests to weave into story contexts naturally: ${likes}.`
        : `- Likes / favorite games & interests for playful analogies: ${likes}.`
    );
  }
  if (dislikes) {
    lines.push(`- Strictly AVOID mentioning or using these dislikes/topics: ${dislikes}.`);
  }
  if (parentNotes) {
    lines.push(`- Additional parent coaching notes: ${parentNotes}.`);
  }
  return lines.join('\n');
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(getGeminiClient()),
  });
});

app.post('/api/gemini/question', geminiRateLimit, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
    return;
  }

  const subject =
    typeof req.body?.subject === 'string' && SUBJECT_PROMPTS[req.body.subject]
      ? req.body.subject
      : 'math';
  const rawDiff = Number(req.body?.difficulty);
  const difficulty = rawDiff === 2 || rawDiff === 3 ? rawDiff : 1;
  const topicFocus =
    typeof req.body?.topicFocus === 'string' ? req.body.topicFocus.trim().slice(0, 80) : '';
  const skillId =
    typeof req.body?.skillId === 'string' ? req.body.skillId.trim().slice(0, 64) : '';
  const recentQuestions = Array.isArray(req.body?.recentQuestions)
    ? (req.body.recentQuestions.filter((q: unknown) => typeof q === 'string').slice(-6) as string[])
    : [];

  const avoidText =
    recentQuestions.length > 0
      ? `Do NOT repeat or closely paraphrase these recent questions:\n- ${recentQuestions.join('\n- ')}`
      : '';
  const personalizationText = buildPersonalizationSnippet(req.body?.childProfile, 'question');

  const prompt = `Create ONE fresh, engaging multiple-choice question for an 8-year-old Indian Grade 4 student.
Subject: ${SUBJECT_PROMPTS[subject]}
Difficulty: ${DIFFICULTY_PROMPTS[difficulty]}
${topicFocus ? `Target skill/topic (keep "topic" equal to "${topicFocus}"): ${topicFocus}` : ''}
${personalizationText ? `\n${personalizationText}\n` : ''}
${avoidText}

Quality rules:
- Double-check all arithmetic, grammar, and scientific facts before choosing correctIndex.
- Use Indian context naturally where appropriate (Rupees ₹, metres/km/kg, Indian names and everyday life).
- Keep the tone cheerful, crisp, and easy for an 8-year-old to read on a laptop screen.
- Provide exactly 4 distinct options with only ONE unambiguously correct answer.
- In "hint", give a tiny guiding clue WITHOUT revealing the answer or option number.
- In "workedExample", write 2-4 concise numbered steps separated by newlines.
- If no reading passage is needed, set "passage" to "".`;

  try {
    const interaction = await ai.interactions.create({
      model: QUESTION_MODEL,
      input: prompt,
      system_instruction:
        'You are an expert Indian CBSE/ICSE Grade 4 educator creating verified, age-appropriate quiz questions.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: QUESTION_SCHEMA,
      },
      store: false,
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Gemini returned an empty response.' });
      return;
    }

    const parsed = JSON.parse(jsonText);
    const options = Array.isArray(parsed.options)
      ? parsed.options.map((o: unknown) => String(o)).slice(0, 4)
      : [];

    if (options.length < 4 || !parsed.question) {
      res.status(502).json({ error: 'Gemini returned an incomplete question.' });
      return;
    }

    const correctIndex = Math.min(3, Math.max(0, Number(parsed.correctIndex) || 0));

    res.json({
      id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      subject,
      skillId: skillId || undefined,
      difficulty,
      source: 'gemini',
      topic: String(topicFocus || parsed.topic || 'General Practice').trim(),
      passage: typeof parsed.passage === 'string' ? parsed.passage.trim() : '',
      question: String(parsed.question).trim(),
      options,
      correctIndex,
      hint: String(parsed.hint || 'Read every clue in the question carefully!').trim(),
      workedExample: String(parsed.workedExample || '').trim(),
      explanation: String(parsed.explanation || 'Great effort!').trim(),
    });
  } catch (err) {
    res.status(getErrorStatus(err)).json({ error: getSafeErrorMessage(err) });
  }
});

app.post('/api/gemini/hint', geminiRateLimit, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
    return;
  }

  const question = req.body?.question;
  if (!question || typeof question.question !== 'string' || !Array.isArray(question.options)) {
    res.status(400).json({ error: 'Invalid question payload for hint request.' });
    return;
  }

  const hintLevel = Number(req.body?.hintLevel) === 2 ? 2 : 1;
  const optionsText = question.options
    .slice(0, 4)
    .map((o: unknown, i: number) => `(${i + 1}) ${String(o)}`)
    .join(' | ');
  const correctIdx = Math.min(3, Math.max(0, Number(question.correctIndex) || 0));
  const correctText = String(question.options[correctIdx] ?? '');

  const prompt = `${question.passage ? `Passage: "${String(question.passage)}"\n` : ''}Question: ${question.question}
Options: ${optionsText}
[Private teacher context only — NEVER say or quote this answer or option number: Option #${correctIdx + 1}: "${correctText}"]

Provide Hint Level ${hintLevel}:
${
  hintLevel === 1
    ? '- Give ONE tiny, encouraging micro-hint (1-2 short sentences) that points the student to the right concept or clue in the question.'
    : '- Give the NEXT concrete first step the student can try on their digital scratchpad, while still leaving the final answer for them to discover!'
}`;

  try {
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: prompt,
      system_instruction:
        'You are Hint Coach, a kind, upbeat tutor for an 8-year-old Grade 4 student in India. Keep hints short, simple, and playful. Never reveal the final answer, eliminate down to one option, or state the option number.',
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const hint = interaction.output_text?.trim();
    if (!hint) {
      res.status(502).json({ error: 'Could not generate a hint right now.' });
      return;
    }

    res.json({ hint, hintLevel });
  } catch (err) {
    res.status(getErrorStatus(err)).json({ error: getSafeErrorMessage(err) });
  }
});

app.post('/api/gemini/check-work', geminiRateLimit, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
    return;
  }

  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
  const question = req.body?.question;
  const alreadySubmitted = Boolean(req.body?.submitted);

  if (!imageBase64 || !question || typeof question.question !== 'string') {
    res.status(400).json({ error: 'Missing scratchpad drawing or question details.' });
    return;
  }

  const correctIdx = Math.min(3, Math.max(0, Number(question.correctIndex) || 0));
  const correctText = Array.isArray(question.options) ? String(question.options[correctIdx] ?? '') : '';

  const prompt = `Look carefully at this 8-year-old Grade 4 student's handwritten digital scratchpad drawing for the following question:
Question: ${question.question}
${alreadySubmitted ? `The student already submitted and the correct answer is "${correctText}".` : `[Private teacher context: the correct answer is "${correctText}". Do NOT reveal this final answer yet!]`}

Instructions:
1. Read whatever handwritten numbers, carry marks, diagrams, or words appear in the drawing.
2. Put a brief summary of what you read in "readSteps" (e.g., "Added 1,245 + 350 and wrote 1,585").
3. Set "status" to:
   - "on_track" if their steps/setup are correct so far
   - "small_mistake" if there is a specific error (e.g., wrong carry, misaligned place value, wrong operation)
   - "unclear" if the drawing is blank or too messy to read
4. Give warm, encouraging 2-3 sentence feedback in "feedback" pointing to the exact step to double-check without spoiling the final answer (unless alreadySubmitted is true).`;

  try {
    const interaction = await ai.interactions.create({
      model: QUESTION_MODEL,
      input: [
        { type: 'image', mime_type: 'image/jpeg', data: imageBase64 },
        { type: 'text', text: prompt },
      ],
      system_instruction:
        'You are a patient, encouraging Grade 4 math and science tutor examining a student’s rough scratchpad work made with a laptop trackpad.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: WORK_CHECK_SCHEMA,
      },
      store: false,
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Could not read the scratchpad drawing.' });
      return;
    }

    const parsed = JSON.parse(jsonText);
    res.json({
      readSteps: String(parsed.readSteps || 'Checked your scratchpad.').trim(),
      status: ['on_track', 'small_mistake', 'unclear'].includes(parsed.status)
        ? parsed.status
        : 'unclear',
      feedback: String(parsed.feedback || 'Keep working step by step — you have got this!').trim(),
    });
  } catch (err) {
    res.status(getErrorStatus(err)).json({ error: getSafeErrorMessage(err) });
  }
});

app.post('/api/gemini/explain', geminiRateLimit, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
    return;
  }

  const questionText = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  const correctAnswer = typeof req.body?.correctAnswer === 'string' ? req.body.correctAnswer.trim() : '';
  const studentExplanation =
    typeof req.body?.studentExplanation === 'string'
      ? req.body.studentExplanation.trim().slice(0, 400)
      : '';

  if (!questionText || !studentExplanation) {
    res.status(400).json({ error: 'Please write a short sentence explaining your thinking.' });
    return;
  }

  const prompt = `An 8-year-old Grade 4 student just answered this question correctly and explained their reasoning!
Question: ${questionText}
Correct Answer: ${correctAnswer}
Student's Explanation: "${studentExplanation}"

Evaluate warmly:
- Set "strongReasoning" to true if they showed real understanding (even with simple kid spelling/grammar!).
- Set "bonusXp" to 15 for a clear, accurate explanation, 10 for a good partial effort, or 0 only if it's pure nonsense/empty.
- Write 1-2 cheerful sentences in "feedback" celebrating their thinking and gently polishing any missed detail.`;

  try {
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: prompt,
      system_instruction: 'You are a warm Indian Grade 4 teacher encouraging students to explain their reasoning.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: EXPLAIN_SCHEMA,
      },
      store: false,
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Could not review your explanation right now.' });
      return;
    }
    const parsed = JSON.parse(jsonText);
    const bonusXp = [0, 10, 15].includes(Number(parsed.bonusXp)) ? Number(parsed.bonusXp) : 10;
    res.json({
      strongReasoning: Boolean(parsed.strongReasoning),
      bonusXp,
      feedback: String(parsed.feedback || 'Great job putting your thinking into words!').trim(),
    });
  } catch (err) {
    res.status(getErrorStatus(err)).json({ error: getSafeErrorMessage(err) });
  }
});

app.post('/api/gemini/bot-chat', geminiRateLimit, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
    return;
  }

  const question = req.body?.question;
  if (!question || typeof question.question !== 'string' || !Array.isArray(question.options)) {
    res.status(400).json({ error: 'Invalid question payload for Sparky.' });
    return;
  }

  const allowedModes = ['clue', 'strategy', 'first_step', 'walkthrough', 'followup'];
  const mode = allowedModes.includes(req.body?.mode) ? req.body.mode : 'clue';
  const submitted = Boolean(req.body?.submitted);
  const selectedIdx =
    typeof req.body?.selectedOptionIndex === 'number' &&
    req.body.selectedOptionIndex >= 0 &&
    req.body.selectedOptionIndex < question.options.length
      ? req.body.selectedOptionIndex
      : null;
  const userMessage =
    typeof req.body?.userMessage === 'string' ? req.body.userMessage.trim().slice(0, 300) : '';
  const history = Array.isArray(req.body?.history)
    ? req.body.history
        .slice(-6)
        .filter(
          (h: unknown) =>
            h &&
            typeof h === 'object' &&
            typeof (h as { text?: unknown }).text === 'string'
        )
        .map(
          (h: { role?: string; text: string }) =>
            `${h.role === 'kid' ? 'Student' : 'Sparky'}: ${h.text.slice(0, 240)}`
        )
        .join('\n')
    : '';

  const optionsText = question.options
    .slice(0, 4)
    .map((o: unknown, i: number) => `(${i + 1}) ${String(o)}`)
    .join(' | ');
  const correctIdx = Math.min(3, Math.max(0, Number(question.correctIndex) || 0));
  const correctText = String(question.options[correctIdx] ?? '');
  const selectedText = selectedIdx !== null ? String(question.options[selectedIdx] ?? '') : '';

  const allowAnswerReveal = submitted || mode === 'walkthrough';
  const spoilerRule = allowAnswerReveal
    ? `You MAY reveal and explain the final correct answer (#${correctIdx + 1}: "${correctText}").`
    : `STRICT NO-SPOILER RULE: Do NOT say the final answer, do NOT quote "${correctText}", do NOT say the option number #${correctIdx + 1}, and do NOT narrow down to a single choice!`;

  let modeInstruction = '';
  if (mode === 'clue') {
    modeInstruction =
      'Rung 1 (Visual Nudge): Give ONE tiny, playful sentence pointing the child’s eyes to the right clue or diagram. Do NOT show numbers or formulas. Return steps: [].';
  } else if (mode === 'strategy') {
    modeInstruction =
      'Rung 2 (Strategy Clue): Name the rule or suggest what to sketch on the scratchpad in 1-2 short sentences without doing the calculation. Return steps: [].';
  } else if (mode === 'first_step') {
    modeInstruction =
      'Give ONLY the first concrete action the student can try on their scratchpad right now (1-2 short sentences). Return steps: [].';
  } else if (mode === 'walkthrough') {
    modeInstruction = `Walk through the FULL solution step by step for an 8-year-old!
- Put a warm 1-sentence intro in "reply" (e.g., "No worries! Let's build the answer together, brick by brick!").
- Put 3 to 5 super clear, bite-sized steps in "steps" ending with the final answer clearly stated.
- Set mood to "explain".`;
  } else {
    modeInstruction = `Answer the student's follow-up question warmly and clearly in 1-3 short sentences!
Student asked: "${userMessage || 'Can you explain that simply?'}"
${
  selectedIdx !== null && selectedIdx !== correctIdx && allowAnswerReveal
    ? `If helpful, kindly explain why their pick ("${selectedText}") isn't quite right and gently point toward "${correctText}".`
    : selectedIdx !== null && !allowAnswerReveal
      ? `The student is currently thinking about option #${selectedIdx + 1} ("${selectedText}") — nudge their thinking kindly without spoiling the answer!`
      : ''
}
Return steps: [].`;
  }

  const personalizationText = buildPersonalizationSnippet(req.body?.childProfile, 'sparky');

  const prompt = `${question.passage ? `Passage: "${String(question.passage)}"\n` : ''}Topic: ${String(question.topic || 'Grade 4 Practice')}
Question: ${question.question}
Options: ${optionsText}
Correct option: #${correctIdx + 1}: "${correctText}"
${selectedIdx !== null ? `Student picked: #${selectedIdx + 1}: "${selectedText}"` : 'Student has not picked yet.'}
${question.workedExample ? `Reference worked example:\n${String(question.workedExample)}` : ''}
${personalizationText ? `\n${personalizationText}\n` : ''}
${history ? `Recent chat:\n${history}` : ''}

${spoilerRule}
${modeInstruction}`;

  try {
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: prompt,
      system_instruction:
        'You are Sparky, a cheerful, blocky toy-robot study buddy for an 8-year-old Grade 4 student in India. You talk with upbeat kid-friendly energy (occasional playful robot charm like "Beep-boop!" or "brick by brick!", never annoying), use simple words, Indian context (₹, metres) when relevant, and short sentences. Never say "Roblox".',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: BOT_CHAT_SCHEMA,
      },
      store: false,
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Sparky stayed quiet for a second. Try again!' });
      return;
    }

    const parsed = JSON.parse(jsonText);
    const mood = ['thinking', 'explain', 'celebrate'].includes(parsed.mood)
      ? parsed.mood
      : mode === 'clue'
        ? 'thinking'
        : 'explain';
    const steps = Array.isArray(parsed.steps)
      ? parsed.steps
          .map((s: unknown) => String(s).trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];

    res.json({
      reply: String(parsed.reply || "Let's tackle this one small step at a time!").trim(),
      mood,
      steps,
    });
  } catch (err) {
    res.status(getErrorStatus(err)).json({ error: getSafeErrorMessage(err) });
  }
});

app.post('/api/gemini/worksheet', geminiRateLimit, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
    return;
  }

  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
  const imageMimeType = typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType.trim() : '';
  const pastedText =
    typeof req.body?.pastedText === 'string' ? req.body.pastedText.trim().slice(0, 20000) : '';
  const title =
    typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : 'Worksheet Quiz';

  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!imageBase64 && !pastedText) {
    res.status(400).json({ error: 'Please upload a worksheet/textbook photo or paste chapter text.' });
    return;
  }
  if (imageBase64 && !allowedMimes.includes(imageMimeType)) {
    res.status(400).json({ error: 'Unsupported image format. Please use JPG, PNG, or WebP.' });
    return;
  }

  const inputBlocks: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = [];

  if (imageBase64 && imageMimeType) {
    inputBlocks.push({
      type: 'image',
      mime_type: imageMimeType,
      data: imageBase64,
    });
  }

  inputBlocks.push({
    type: 'text',
    text: `Analyze the provided Grade 4 Indian CBSE/ICSE school textbook chapter / worksheet ${
      pastedText ? `and text:\n"""\n${pastedText}\n"""` : ''
    }

Generate an adaptive 10-question multiple-choice quiz based closely on the concepts shown:
- 3 Warm-Up questions (difficulty: 1)
- 4 Explorer questions (difficulty: 2)
- 3 Champion questions (difficulty: 3)

For every question:
- Verify the answer carefully so correctIndex (0-3) is 100% accurate.
- Provide exactly 4 options.
- Include a non-spoiler micro-hint for an 8-year-old.
- Include a concise 2-4 step workedExample.
- Include a cheerful 1-sentence explanation.
- Set "passage" to "" when not needed.
Suggested title: "${title || 'Worksheet Quiz'}"`,
  });

  try {
    const interaction = await ai.interactions.create({
      model: QUESTION_MODEL,
      input: inputBlocks,
      system_instruction:
        'You are an expert Indian CBSE/ICSE Grade 4 teacher turning textbook pages and worksheets into accurate, engaging adaptive quizzes.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: WORKSHEET_QUIZ_SCHEMA,
      },
      store: false,
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Gemini returned an empty quiz response.' });
      return;
    }

    const parsed = JSON.parse(jsonText);
    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
    const questions = rawQuestions
      .slice(0, 10)
      .filter(
        (q: { question?: unknown; options?: unknown }) =>
          typeof q?.question === 'string' && Array.isArray(q?.options)
      )
      .map((q: Record<string, unknown>, idx: number) => ({
        id: `custom-${Date.now()}-${idx}`,
        subject: 'custom',
        source: 'gemini-worksheet',
        difficulty: Math.min(3, Math.max(1, Number(q.difficulty) || 2)) as 1 | 2 | 3,
        topic: String(q.topic || title || 'Worksheet Practice').trim().slice(0, 80),
        passage: typeof q.passage === 'string' ? q.passage.trim() : '',
        question: String(q.question).trim().slice(0, 800),
        options: (q.options as unknown[]).map((o) => String(o)).slice(0, 4),
        correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
        hint: String(q.hint || 'Look carefully at the key words in the question.').trim(),
        workedExample: String(q.workedExample || '').trim(),
        explanation: String(q.explanation || 'Well done!').trim(),
      }));

    if (questions.length === 0) {
      res.status(502).json({
        error: 'Could not extract valid questions from that content. Try a clearer photo or more text.',
      });
      return;
    }

    res.json({
      id: `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: String(parsed.detectedTitle || title || 'Worksheet Quiz').trim().slice(0, 120),
      questionCount: questions.length,
      createdAt: new Date().toISOString(),
      questions,
    });
  } catch (err) {
    res.status(getErrorStatus(err)).json({ error: getSafeErrorMessage(err) });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    // With HMR disabled in the preview container, serve a style-only /@vite/client
    // shim so Vite's CSS & React Refresh imports work without opening an unused
    // WebSocket to port 24678.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(
        [
          'export function createHotContext() {',
          '  return { data: {}, accept() {}, dispose() {}, prune() {}, invalidate() {}, decline() {}, on() {}, off() {}, send() {} };',
          '}',
          'export function updateStyle(id, content) {',
          '  let style = document.querySelector(`style[data-vite-dev-id="${id}"]`);',
          '  if (!style) {',
          '    style = document.createElement("style");',
          '    style.setAttribute("type", "text/css");',
          '    style.setAttribute("data-vite-dev-id", id);',
          '    document.head.appendChild(style);',
          '  }',
          '  style.textContent = content;',
          '}',
          'export function removeStyle(id) {',
          '  const style = document.querySelector(`style[data-vite-dev-id="${id}"]`);',
          '  if (style) style.remove();',
          '}',
          'export function injectQuery(url, queryToInject) {',
          '  if (!url.includes("?")) return `${url}?${queryToInject}`;',
          '  return `${url}&${queryToInject}`;',
          '}',
          'export function ErrorOverlay() {}',
          'export default {};',
        ].join('\n')
      );
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BrainSpark Grade 4 server running on http://localhost:${PORT}`);
  });
}

startServer();
