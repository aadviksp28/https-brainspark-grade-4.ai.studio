import { ArrowDown, ArrowUp, CheckCircle2, XCircle } from 'lucide-react';

interface OrderItem {
  id: string;
  text: string;
}

interface OrderStepsCardProps {
  items: OrderItem[];
  orderIds: string[];
  correctOrder?: string[];
  disabled?: boolean;
  submitted?: boolean;
  onChangeOrder: (nextIds: string[]) => void;
}

export default function OrderStepsCard({
  items,
  orderIds,
  correctOrder = [],
  disabled = false,
  submitted = false,
  onChangeOrder,
}: OrderStepsCardProps) {
  const byId = new Map(items.map((item) => [item.id, item]));

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= orderIds.length) return;
    const next = [...orderIds];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    onChangeOrder(next);
  };

  return (
    <div className="mb-6 space-y-2.5">
      {!submitted && (
        <p className="text-xs font-semibold text-slate-600">
          Use the Up / Down buttons to put the steps in order from 1 (first) to {orderIds.length} (last):
        </p>
      )}
      <div className="space-y-2">
        {orderIds.map((id, idx) => {
          const item = byId.get(id);
          if (!item) return null;
          const inRightSpot = submitted && correctOrder[idx] === id;
          const inWrongSpot = submitted && correctOrder.length > 0 && correctOrder[idx] !== id;

          return (
            <div
              key={id}
              className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                inRightSpot
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                  : inWrongSpot
                    ? 'bg-rose-50 border-rose-400 text-rose-950'
                    : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-300 font-mono text-xs font-bold text-slate-700 flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="text-sm sm:text-[15px] leading-snug pt-0.5">
                  {item.text}
                </span>
              </div>

              {submitted ? (
                inRightSpot ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )
              ) : (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={disabled || idx === 0}
                    aria-label={`Move step ${idx + 1} up`}
                    onClick={() => move(idx, -1)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-35 text-slate-700"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || idx === orderIds.length - 1}
                    aria-label={`Move step ${idx + 1} down`}
                    onClick={() => move(idx, 1)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-35 text-slate-700"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
