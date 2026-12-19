import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '12mb' }));

const QUESTION_MODEL = 'gemini-4-hydrogen';
const HINT_MODEL = 'gemini-helium';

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
  const status = (err as { status?: number; statusCode?: number })?.status
    ?? (err as { statusCode?: number })?.statusCode;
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
      description: 'Short CBSE/ICSE Grade 4 topic name (e.g., Fractions, Verbs & Tenses, States of Matter)',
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
  required: ['topic', 'passage', 'question', 'options', 'correctIndex', 'hint', 'workedExample', 'explanation'],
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

const SUBJECT_PROMPTS: Record<string, string> = {
  math: 'Grade 4 Mathematics & Logic (Indian CBSE/ICSE syllabus: multi-digit addition/subtraction/multiplication/division, fractions & equivalent fractions, number patterns, time, money in ₹, perimeter/area, and practical word problems)',
  english: 'Grade 4 English Grammar & Comprehension (Indian CBSE/ICSE syllabus: nouns, pronouns, verbs & tenses, adjectives, adverbs, articles, prepositions, punctuation, synonyms/antonyms, or a short 3-sentence reading comprehension passage)',
  evs: 'Grade 4 General Science / EVS (Indian CBSE/ICSE syllabus: plants & photosynthesis, human body, teeth & digestion, states of matter, water cycle, force/energy, solar system, and Indian ecosystems/adaptations)',
};

const DIFFICULTY_PROMPTS: Record<number, string> = {
  1: 'Level 1 (Warm-Up / Easy): friendly single-step concept, gentle numbers, very clear wording.',
  2: 'Level 2 (Explorer / Grade 4 Standard): classic CBSE/ICSE Grade 4 classroom/exam question.',
  3: 'Level 3 (Champion / Challenge): multi-step reasoning or clever Grade 4 Olympiad-style twist.',
};

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(getGeminiClient()),
  });
});

app.post('/api/gemini/question', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
    return;
  }

  const subject = typeof req.body?.subject === 'string' && SUBJECT_PROMPTS[req.body.subject]
    ? req.body.subject
    : 'math';
  const rawDiff = Number(req.body?.difficulty);
  const difficulty = rawDiff === 2 || rawDiff === 3 ? rawDiff : 1;
  const topicFocus = typeof req.body?.topicFocus === 'string' ? req.body.topicFocus.trim().slice(0, 80) : '';
  const recentQuestions = Array.isArray(req.body?.recentQuestions)
    ? req.body.recentQuestions.filter((q: unknown) => typeof q === 'string').slice(-6) as string[]
    : [];

  const avoidText = recentQuestions.length > 0
    ? `Do NOT repeat or closely paraphrase these recent questions:\n- ${recentQuestions.join('\n- ')}`
    : '';

  const prompt = `Create ONE fresh, engaging multiple-choice question for an 8-year-old Indian Grade 4 student.
Subject: ${SUBJECT_PROMPTS[subject]}
Difficulty: ${DIFFICULTY_PROMPTS[difficulty]}
${topicFocus ? `Focus specifically on this topic: ${topicFocus}` : ''}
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
      system_instruction: 'You are an expert Indian CBSE/ICSE Grade 4 educator creating verified, age-appropriate quiz questions.',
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
      difficulty,
      source: 'gemini',
      topic: String(parsed.topic || 'General Practice').trim(),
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

app.post('/api/gemini/hint', async (req, res) => {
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
${hintLevel === 1
    ? '- Give ONE tiny, encouraging micro-hint (1-2 short sentences) that points the student to the right concept or clue in the question.'
    : '- Give the NEXT concrete first step the student can try on their digital scratchpad, while still leaving the final answer for them to discover!'}`;

  try {
    const interaction = await ai.interactions.create({
      model: HINT_MODEL,
      input: prompt,
      system_instruction: 'You are Hint Coach, a kind, upbeat tutor for an 8-year-old Grade 4 student in India. Keep hints short, simple, and playful. Never reveal the final answer, eliminate down to one option, or state the option number.',
      generation_config: {
        thinking_level: 'low',
      },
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

app.post('/api/gemini/worksheet', async (req, res) => {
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
  const pastedText = typeof req.body?.pastedText === 'string' ? req.body.pastedText.trim().slice(0, 20000) : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : 'Custom Worksheet Quiz';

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
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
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
Suggested title: "${title || 'Custom Worksheet Quiz'}"`,
  });

  try {
    const interaction = await ai.interactions.create({
      model: QUESTION_MODEL,
      input: inputBlocks,
      system_instruction: 'You are an expert Indian CBSE/ICSE Grade 4 teacher turning textbook pages and worksheets into accurate, engaging adaptive quizzes.',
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
      .filter((q: { question?: unknown; options?: unknown }) => typeof q?.question === 'string' && Array.isArray(q?.options))
      .map((q: Record<string, unknown>, idx: number) => ({
        id: `custom-${Date.now()}-${idx}`,
        subject: 'custom',
        source: 'gemini-worksheet',
        difficulty: Math.min(3, Math.max(1, Number(q.difficulty) || 2)) as 1 | 2 | 3,
        topic: String(q.topic || title || 'Worksheet Practice').trim(),
        passage: typeof q.passage === 'string' ? q.passage.trim() : '',
        question: String(q.question).trim(),
        options: (q.options as unknown[]).map((o) => String(o)).slice(0, 4),
        correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
        hint: String(q.hint || 'Look carefully at the key words in the question.').trim(),
        workedExample: String(q.workedExample || '').trim(),
        explanation: String(q.explanation || 'Well done!').trim(),
      }));

    if (questions.length === 0) {
      res.status(502).json({ error: 'Could not extract valid questions from that content. Try a clearer photo or more text.' });
      return;
    }

    res.json({
      title: String(parsed.detectedTitle || title || 'Custom Worksheet Quiz').trim(),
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
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
