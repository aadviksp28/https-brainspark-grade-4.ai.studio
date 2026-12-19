import type { CoreSubjectId, CustomQuiz, DifficultyLevel, QuizQuestion } from '../types';

export async function checkServerHealth(): Promise<{ ok: boolean; geminiConfigured: boolean }> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, geminiConfigured: false };
    return (await res.json()) as { ok: boolean; geminiConfigured: boolean };
  } catch {
    return { ok: false, geminiConfigured: false };
  }
}

export async function requestAdaptiveQuestion(params: {
  subject: CoreSubjectId;
  difficulty: DifficultyLevel;
  topicFocus?: string;
  recentQuestions: string[];
}): Promise<QuizQuestion> {
  const res = await fetch('/api/gemini/question', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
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
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Hint Coach is unavailable right now.');
  }
  return String(data.hint || '').trim();
}

export async function scanWorksheetToQuiz(params: {
  imageBase64?: string;
  imageMimeType?: string;
  pastedText?: string;
  title?: string;
}): Promise<CustomQuiz> {
  const res = await fetch('/api/gemini/worksheet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to generate quiz from that worksheet.');
  }
  return data as CustomQuiz;
}
