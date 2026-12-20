import { CalendarClock, CheckCircle2, Compass, Play, Sprout, X } from 'lucide-react';
import type { DailyPlanItem, DailyPlanState, DiagnosticState } from '../types';

interface DailyPlanDrawerProps {
  plan: DailyPlanState;
  diagnostic?: DiagnosticState;
  onStartItem: (item: DailyPlanItem) => void;
  onStartDiagnostic: () => void;
  onClose: () => void;
}

export default function DailyPlanDrawer({
  plan,
  diagnostic,
  onStartItem,
  onStartDiagnostic,
  onClose,
}: DailyPlanDrawerProps) {
  const completedCount = plan.items.filter((i) => i.completed).length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-settle">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Today&apos;s Balanced Plan
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {completedCount} of {plan.items.length} quests completed · ~15 mins total
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily plan"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          {plan.items.map((item) => {
            const isReview = item.type === 'review';
            const isProject = item.type === 'project';
            return (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                  item.completed
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : isReview
                      ? 'bg-amber-50/70 border-amber-200'
                      : isProject
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  {item.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : isReview ? (
                    <CalendarClock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  ) : isProject ? (
                    <Sprout className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Compass className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{item.label}</p>
                    <p className="text-xs text-slate-600">{item.subtitle}</p>
                  </div>
                </div>

                {item.completed ? (
                  <span className="text-xs font-bold text-emerald-700 shrink-0">Done</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onStartItem(item);
                      onClose();
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-white text-xs font-semibold shrink-0 transition-colors ${
                      isReview
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : isProject
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    <Play className="w-3 h-3" />
                    Go
                  </button>
                )}
              </div>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-slate-800">
                {diagnostic?.status === 'done'
                  ? 'Starting Check Completed'
                  : '12-Question Starting Check (Optional)'}
              </p>
              <p className="text-[11px] text-slate-500">
                {diagnostic?.status === 'done'
                  ? diagnostic.summary || 'Placement saved for Math, English & Science.'
                  : 'Quick, no-pressure check to find the right starting level.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartDiagnostic();
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap"
            >
              {diagnostic?.status === 'in_progress'
                ? 'Resume Check'
                : diagnostic?.status === 'done'
                  ? 'Retake Check'
                  : 'Start Check'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
