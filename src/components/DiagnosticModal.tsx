import { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, X } from 'lucide-react';
import type {
  CoreSubjectId,
  DiagnosticAnswerRecord,
  DiagnosticState,
  DifficultyLevel,
} from '../types';
import { DIAGNOSTIC_QUESTIONS } from '../data/fractionsPathway';
import { computeDiagnosticPlacement } from '../utils/learning';
import QuestionVisual from './QuestionVisual';

interface DiagnosticModalProps {
  initialState?: DiagnosticState;
  onSaveProgress: (nextState: DiagnosticState) => void;
  onComplete: (
    result: DiagnosticState,
    recommendedLevels: Record<CoreSubjectId, DifficultyLevel>
  ) => void;
  onClose: () => void;
}

const LEVEL_LABEL: Record<DifficultyLevel, string> = {
  1: 'Warm-Up',
  2: 'Explorer',
  3: 'Champion',
};

export default function DiagnosticModal({
  initialState,
  onSaveProgress,
  onComplete,
  onClose,
}: DiagnosticModalProps) {
  const startingAnswers =
    initialState?.status === 'in_progress' ? initialState.answers : [];
  const [answers, setAnswers] = useState<DiagnosticAnswerRecord[]>(startingAnswers);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [doneResult, setDoneResult] = useState<DiagnosticState | null>(
    initialState?.status === 'done' && startingAnswers.length === 0 && initialState.recommendedLevels
      ? initialState
      : null
  );

  const currentIdx = answers.length;
  const question = DIAGNOSTIC_QUESTIONS[currentIdx];

  const handleNext = () => {
    if (!question || selectedOpt === null) return;
    const record: DiagnosticAnswerRecord = {
      questionId: question.id,
      subject: question.subject as CoreSubjectId,
      skillId: question.skillId,
      correct: selectedOpt === question.correctIndex,
    };
    const nextAnswers = [...answers, record];
    setAnswers(nextAnswers);
    setSelectedOpt(null);

    if (nextAnswers.length >= DIAGNOSTIC_QUESTIONS.length) {
      const placement = computeDiagnosticPlacement(nextAnswers);
      const finished: DiagnosticState = {
        status: 'done',
        completedAt: new Date().toISOString(),
        answers: nextAnswers,
        recommendedLevels: placement.recommendedLevels,
        summary: placement.summary,
      };
      setDoneResult(finished);
      onComplete(finished, placement.recommendedLevels);
    } else {
      onSaveProgress({
        status: 'in_progress',
        answers: nextAnswers,
      });
    }
  };

  const countFor = (subj: CoreSubjectId) => {
    const list = (doneResult?.answers ?? answers).filter((a) => a.subject === subj);
    return {
      correct: list.filter((a) => a.correct).length,
      total: list.length,
    };
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden animate-settle">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Quick Skill Check (No Grades)
              </h2>
              <p className="text-xs text-slate-500">
                {doneResult
                  ? 'Your Starting Map is ready!'
                  : `Question ${currentIdx + 1} of ${DIAGNOSTIC_QUESTIONS.length} · Hints paused so we find your true starting spot`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Pause and close skill check"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {!doneResult && question ? (
            <div className="space-y-5">
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-300"
                  style={{
                    width: `${Math.round(((currentIdx + 1) / DIAGNOSTIC_QUESTIONS.length) * 100)}%`,
                  }}
                />
              </div>

              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {question.topic}
              </div>

              {question.passage && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 leading-relaxed">
                  {question.passage}
                </div>
              )}

              {question.visual && <QuestionVisual visual={question.visual} />}

              <h3 className="font-display text-xl font-bold text-slate-900 leading-snug">
                {question.question}
              </h3>

              <div className="grid grid-cols-1 gap-2.5">
                {question.options.map((opt, idx) => {
                  const picked = selectedOpt === idx;
                  return (
                    <button
                      key={`${question.id}-${idx}`}
                      type="button"
                      onClick={() => setSelectedOpt(idx)}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-base font-medium transition-colors flex items-center gap-3 ${
                        picked
                          ? 'bg-blue-50 border-blue-600 text-blue-950 ring-1 ring-blue-600'
                          : 'bg-slate-50 border-slate-200 hover:border-blue-400 text-slate-900'
                      }`}
                    >
                      <span
                        className={`keycap w-7 h-7 rounded-md border flex items-center justify-center text-xs font-bold shrink-0 ${
                          picked
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-white border-slate-300 text-slate-700'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : doneResult && doneResult.recommendedLevels ? (
            <div className="space-y-5 text-center py-2">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <div>
                <h3 className="font-display text-2xl font-bold text-slate-900">
                  Your Starting Map is Set!
                </h3>
                <p className="text-sm text-slate-600 mt-1 max-w-[46ch] mx-auto">
                  Great job trying solo! We kept all your previous XP and SmartScores safe and tuned your starting levels below.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                {(
                  [
                    { id: 'math', label: 'Math & Logic' },
                    { id: 'english', label: 'English' },
                    { id: 'evs', label: 'Science & EVS' },
                  ] as Array<{ id: CoreSubjectId; label: string }>
                ).map((subj) => {
                  const s = countFor(subj.id);
                  const lvl = doneResult.recommendedLevels![subj.id];
                  return (
                    <div
                      key={subj.id}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <p className="text-xs font-semibold text-slate-500">{subj.label}</p>
                      <p className="font-display text-lg font-bold text-slate-900 mt-1">
                        {LEVEL_LABEL[lvl]}
                      </p>
                      <p className="text-xs text-slate-600 mt-1 tabular-nums">
                        {s.correct}/{s.total || 4} solo
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          {!doneResult ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Pause & finish later
              </button>
              <button
                type="button"
                disabled={selectedOpt === null}
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-sm font-semibold transition-colors"
              >
                {currentIdx + 1 >= DIAGNOSTIC_QUESTIONS.length ? 'Finish & See Map' : 'Next'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
              >
                Start Learning
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
