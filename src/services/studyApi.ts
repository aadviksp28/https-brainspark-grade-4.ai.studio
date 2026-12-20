import type {
  ChildProfile,
  CoreSubjectId,
  CustomQuiz,
  DifficultyLevel,
  ExplainResult,
  QuizQuestion,
  SparkyChatMode,
  SparkyMessage,
  SparkyReply,
  WorkCheckResult,
} from '../types';

let activeStudentId: string | null = null;

export function setStudyApiStudentId(uid: string | null): void {
  activeStudentId = uid;
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeStudentId) {
    headers['x-student-id'] = activeStudentId;
  }
  return headers;
}

export async function checkServerHealth(): Promise<{ ok: boolean; geminiConfigured: boolean }> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, geminiConfigured: false };
    return (await res.json()) as { ok: boolean; geminiConfigured: boolean };
  } catch {
    return { ok: false, geminiConfigured: false };
  }
}

export async function requestAdaptiveQuestion(
  params: {
    subject: CoreSubjectId;
    difficulty: DifficultyLevel;
    skillId?: string;
    topicFocus?: string;
    recentQuestions: string[];
    childProfile?: ChildProfile;
  },
  signal?: AbortSignal
): Promise<QuizQuestion> {
  const res = await fetch('/api/gemini/question', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(params),
    signal,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not load a new question right now.');
  }
  return data as QuizQuestion;
}

export async function requestHintFromCoach(params: {
  question: QuizQuestion;
  hintLevel: 1 | 2;
}): Promise<string> {
  const res = await fetch('/api/gemini/hint', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Hint Coach is unavailable right now.');
  }
  return String(data.hint || '').trim();
}

export async function requestSparkyReply(params: {
  question: QuizQuestion;
  mode: SparkyChatMode;
  userMessage?: string;
  history?: Pick<SparkyMessage, 'role' | 'text'>[];
  submitted: boolean;
  selectedOptionIndex?: number | null;
  childProfile?: ChildProfile;
}): Promise<SparkyReply> {
  const res = await fetch('/api/gemini/bot-chat', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Sparky is taking a quick power nap.');
  }
  return {
    reply: String(data?.reply || "Let's solve this step by step!").trim(),
    mood:
      data?.mood === 'celebrate' || data?.mood === 'thinking' || data?.mood === 'explain'
        ? data.mood
        : 'explain',
    steps: Array.isArray(data?.steps)
      ? data.steps.map((s: unknown) => String(s).trim()).filter(Boolean)
      : [],
  };
}

export async function checkScratchpadWork(params: {
  imageBase64: string;
  question: QuizQuestion;
  submitted: boolean;
}): Promise<WorkCheckResult> {
  const res = await fetch('/api/gemini/check-work', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not check your rough work right now.');
  }
  return data as WorkCheckResult;
}

export async function evaluateExplanation(params: {
  question: string;
  correctAnswer: string;
  studentExplanation: string;
}): Promise<ExplainResult> {
  const res = await fetch('/api/gemini/explain', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not review your explanation.');
  }
  return data as ExplainResult;
}

export async function scanWorksheetToQuiz(params: {
  imageBase64?: string;
  imageMimeType?: string;
  pastedText?: string;
  title?: string;
}): Promise<CustomQuiz> {
  const res = await fetch('/api/gemini/worksheet', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to generate quiz from that worksheet.');
  }
  return data as CustomQuiz;
}
