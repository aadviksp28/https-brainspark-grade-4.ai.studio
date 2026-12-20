import { useEffect, useState } from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import type { ArrayModelSpec, ChildThemeId } from '../types';
import { getThemeFlavor, renderThemeTokenSymbol } from '../utils/themeFlavor';

interface ArrayLabProps {
  spec: ArrayModelSpec;
  themeId?: ChildThemeId;
  interactive?: boolean;
  compact?: boolean;
  highlightCount?: number | null;
}

/**
 * Interactive visual model for Grade 4 multiplication & division:
 *  - 'array': rows × cols grid with tap-to-highlight skip-counting and optional split column
 *  - 'groups': equal groups drawn side-by-side showing repeated addition
 *  - 'sharing': hands-on fair distributor dealing 1 item per tray per round (shows quotient & remainder)
 */
export default function ArrayLab({
  spec,
  themeId = 'sparky_gold',
  interactive = true,
  compact = false,
  highlightCount = null,
}: ArrayLabProps) {
  const flavor = getThemeFlavor({ themeId, likes: '', dislikes: '', parentNotes: '' });
  const symbol = renderThemeTokenSymbol(themeId);

  const [activeRows, setActiveRows] = useState<number>(
    spec.mode === 'array' ? Math.min(spec.rows, 2) : 0
  );
  const [dealtRounds, setDealtRounds] = useState<number>(0);

  useEffect(() => {
    if (spec.mode === 'array') {
      setActiveRows(highlightCount ?? spec.rows);
    }
    setDealtRounds(0);
  }, [spec, highlightCount]);

  if (spec.mode === 'array') {
    const safeRows = Math.max(1, Math.min(8, spec.rows));
    const safeCols = Math.max(1, Math.min(12, spec.cols));
    const shownRows = Math.max(0, Math.min(safeRows, activeRows));
    const splitCol =
      spec.highlightSplitCol && spec.highlightSplitCol > 0 && spec.highlightSplitCol < safeCols
        ? spec.highlightSplitCol
        : null;
    const total = safeRows * safeCols;
    const counted = shownRows * safeCols;

    return (
      <div className={`rounded-2xl border border-slate-200 bg-slate-50/80 ${compact ? 'p-3.5' : 'p-4 sm:p-5'} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-slate-800">
              {spec.label || `${safeRows} rows of ${safeCols} ${spec.itemLabel || flavor.tokenPlural}`}
            </p>
            <p className="text-[11px] text-slate-500">
              {interactive ? 'Tap a row number to skip-count row by row.' : 'Visual rows and columns'}
            </p>
          </div>
          <span className="font-mono text-xs font-bold text-slate-800 tabular-nums">
            {shownRows} × {safeCols} = {counted}
            {shownRows < safeRows ? ` (of ${total})` : ''}
          </span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex flex-col gap-1.5 min-w-max">
            {Array.from({ length: safeRows }).map((_, rIdx) => {
              const rowNum = rIdx + 1;
              const isLit = rowNum <= shownRows;
              return (
                <div key={rIdx} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!interactive}
                    onClick={() => setActiveRows(rowNum)}
                    aria-label={`Highlight up to row ${rowNum} (${rowNum * safeCols} items)`}
                    className={`w-7 h-7 rounded-lg font-mono text-xs font-bold border transition-colors shrink-0 tabular-nums ${
                      isLit
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-300 text-slate-600 hover:border-blue-500'
                    }`}
                  >
                    {rowNum}
                  </button>

                  <div className="flex items-center gap-1.5">
                    {Array.from({ length: safeCols }).map((__, cIdx) => {
                      const inRightSplit = splitCol !== null && cIdx >= splitCol;
                      const dotBg = !isLit
                        ? '#e2e8f0'
                        : inRightSplit
                          ? '#0ea5e9'
                          : flavor.dotColor;
                      const dotFg = isLit ? '#ffffff' : '#94a3b8';
                      return (
                        <span
                          key={cIdx}
                          className={`${compact ? 'w-6 h-6 text-[10px]' : 'w-7 h-7 text-xs'} rounded-lg flex items-center justify-center font-bold border transition-all duration-200 ${
                            inRightSplit && cIdx === splitCol ? 'ml-2' : ''
                          } ${isLit ? 'border-slate-900/20 scale-100' : 'border-slate-300 scale-95 opacity-60'}`}
                          style={{ backgroundColor: dotBg, color: dotFg }}
                          aria-hidden="true"
                        >
                          {symbol}
                        </span>
                      );
                    })}
                  </div>

                  <span
                    className={`font-mono text-xs font-bold tabular-nums pl-1 ${
                      isLit ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    {rowNum * safeCols}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {splitCol !== null ? (
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700 pt-1 border-t border-slate-200/80 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: flavor.dotColor }} />
              {safeRows} × {splitCol} = {safeRows * splitCol}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" />
              {safeRows} × {safeCols - splitCol} = {safeRows * (safeCols - splitCol)}
            </span>
            <span className="text-slate-900 font-bold">
              Together = {total}
            </span>
          </div>
        ) : (
          <p className="text-xs font-mono text-slate-600 tabular-nums">
            {shownRows > 0
              ? `${Array.from({ length: shownRows }).map(() => safeCols).join(' + ')} = ${counted}`
              : 'Tap row 1 to start skip-counting!'}
          </p>
        )}
      </div>
    );
  }

  if (spec.mode === 'groups') {
    const safeGroups = Math.max(1, Math.min(8, spec.groups));
    const safePerGroup = Math.max(1, Math.min(10, spec.perGroup));
    const litGroups = highlightCount !== null ? Math.min(safeGroups, highlightCount) : safeGroups;
    const total = safeGroups * safePerGroup;

    return (
      <div className={`rounded-2xl border border-slate-200 bg-slate-50/80 ${compact ? 'p-3.5' : 'p-4 sm:p-5'} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-slate-800">
            {spec.label || `${safeGroups} equal ${spec.groupLabel || 'groups'} of ${safePerGroup}`}
          </p>
          <span className="font-mono text-xs font-bold text-slate-800 tabular-nums">
            {litGroups} × {safePerGroup} = {litGroups * safePerGroup}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {Array.from({ length: safeGroups }).map((_, gIdx) => {
            const active = gIdx < litGroups;
            return (
              <div
                key={gIdx}
                className={`rounded-xl border-2 p-2.5 flex flex-col gap-2 transition-all ${
                  active ? flavor.groupRing : 'border-dashed border-slate-300 bg-white opacity-50'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                  {spec.groupLabel ? `${spec.groupLabel} ${gIdx + 1}` : `Group ${gIdx + 1}`}
                </span>
                <div className="flex flex-wrap gap-1">
                  {Array.from({ length: safePerGroup }).map((__, iIdx) => (
                    <span
                      key={iIdx}
                      className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                      style={{ backgroundColor: active ? flavor.dotColor : '#cbd5e1' }}
                      aria-hidden="true"
                    >
                      {symbol}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs font-mono text-slate-600 tabular-nums">
          {Array.from({ length: litGroups }).map(() => safePerGroup).join(' + ')} = {litGroups * safePerGroup}
          {litGroups < safeGroups ? ` (total when all filled: ${total})` : ''}
        </p>
      </div>
    );
  }

  // Interactive Fair Sharing / Division distributor
  const safeTotal = Math.max(2, Math.min(36, spec.total));
  const safeGroups = Math.max(2, Math.min(8, spec.groups));
  const fullRounds = Math.floor(safeTotal / safeGroups);
  const effectiveRounds =
    highlightCount !== null ? Math.min(fullRounds, highlightCount) : dealtRounds;
  const distributed = effectiveRounds * safeGroups;
  const remaining = Math.max(0, safeTotal - distributed);
  const canDealMore = remaining >= safeGroups;

  return (
    <div className={`rounded-2xl border border-slate-200 bg-slate-50/80 ${compact ? 'p-3.5' : 'p-4 sm:p-5'} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-slate-800">
            {spec.label || `Share ${safeTotal} ${spec.itemLabel || flavor.tokenPlural} equally into ${safeGroups} ${spec.trayLabel || 'trays'}`}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            Left in pile: <strong className="text-slate-900">{remaining}</strong> · Each tray has:{' '}
            <strong className="text-slate-900">{effectiveRounds}</strong>
          </p>
        </div>

        {interactive && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canDealMore}
              onClick={() => setDealtRounds((r) => Math.min(fullRounds, r + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Deal 1 Each
            </button>
            <button
              type="button"
              disabled={effectiveRounds === 0}
              onClick={() => setDealtRounds(0)}
              aria-label="Reset sharing trays"
              className="p-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-slate-600"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
        {Array.from({ length: safeGroups }).map((_, tIdx) => (
          <div
            key={tIdx}
            className="rounded-xl border border-slate-200 bg-white p-2.5 min-h-[68px] flex flex-col gap-1.5"
          >
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
              {spec.trayLabel ? `${spec.trayLabel} ${tIdx + 1}` : `Tray ${tIdx + 1}`}
            </span>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: effectiveRounds }).map((__, iIdx) => (
                <span
                  key={iIdx}
                  className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-white animate-sparky-pop"
                  style={{ backgroundColor: flavor.dotColor }}
                  aria-hidden="true"
                >
                  {symbol}
                </span>
              ))}
              {effectiveRounds === 0 && (
                <span className="text-[10px] text-slate-400">Empty</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {!canDealMore && (
        <div className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 tabular-nums">
          {safeTotal} ÷ {safeGroups} = <strong>{fullRounds}</strong> each
          {remaining > 0 ? ` with ${remaining} left over (remainder ${remaining})!` : ' — shared perfectly with 0 left over!'}
        </div>
      )}
    </div>
  );
}
