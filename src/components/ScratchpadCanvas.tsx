import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  AlignJustify,
  AlertCircle,
  CheckCircle2,
  Eraser,
  Grid,
  HelpCircle,
  ScanEye,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { QuizQuestion, WorkCheckResult } from '../types';
import { checkScratchpadWork } from '../services/studyApi';

const PEN_COLORS = [
  { name: 'Slate', value: '#0f172a' },
  { name: 'Cobalt', value: '#2563eb' },
  { name: 'Crimson', value: '#dc2626' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Violet', value: '#7c3aed' },
];

type PaperMode = 'grid' | 'ruled' | 'blank';
type ToolMode = 'pen' | 'eraser';

interface ScratchpadCanvasProps {
  questionLabel: string;
  currentQuestion: QuizQuestion | null;
  submitted: boolean;
  geminiAvailable: boolean;
}

export default function ScratchpadCanvas({
  questionLabel,
  currentQuestion,
  submitted,
  geminiAvailable,
}: ScratchpadCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef({ x: 0, y: 0 });
  const historyRef = useRef<ImageData[]>([]);

  const [color, setColor] = useState('#2563eb');
  const [lineWidth, setLineWidth] = useState<3 | 6>(3);
  const [tool, setTool] = useState<ToolMode>('pen');
  const [paperMode, setPaperMode] = useState<PaperMode>('grid');
  const [canUndo, setCanUndo] = useState(false);
  const [hasInk, setHasInk] = useState(false);

  const [checkingWork, setCheckingWork] = useState(false);
  const [workFeedback, setWorkFeedback] = useState<WorkCheckResult | null>(null);
  const [checkError, setCheckError] = useState('');

  // Clear old feedback when moving to a new question
  useEffect(() => {
    setWorkFeedback(null);
    setCheckError('');
  }, [currentQuestion?.id]);

  const saveSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    try {
      const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
      historyRef.current = [...historyRef.current.slice(-19), snapshot];
      setCanUndo(historyRef.current.length > 0);
    } catch {
      // Ignore transient canvas snapshot errors
    }
  }, []);

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    saveSnapshot();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
    setWorkFeedback(null);
    setCheckError('');
  }, [saveSnapshot]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let rafId: number | null = null;
    let lastCssW = 0;
    let lastCssH = 0;

    const resizeCanvas = () => {
      const cssW = Math.round(container.clientWidth);
      const cssH = Math.round(container.clientHeight);
      if (cssW === 0 || cssH === 0) return;
      if (cssW === lastCssW && cssH === lastCssH) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);

      if (Math.abs(canvas.width - targetW) <= 1 && Math.abs(canvas.height - targetH) <= 1) {
        lastCssW = cssW;
        lastCssH = cssH;
        return;
      }

      let preserved: HTMLCanvasElement | null = null;
      if (canvas.width > 0 && canvas.height > 0) {
        preserved = document.createElement('canvas');
        preserved.width = canvas.width;
        preserved.height = canvas.height;
        const pCtx = preserved.getContext('2d');
        pCtx?.drawImage(canvas, 0, 0);
      }

      lastCssW = cssW;
      lastCssH = cssH;
      canvas.width = targetW;
      canvas.height = targetH;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (preserved) {
        ctx.drawImage(preserved, 0, 0, cssW, cssH);
      }
      historyRef.current = [];
      setCanUndo(false);
    };

    const scheduleResize = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(resizeCanvas);
    };

    resizeCanvas();
    const observer = new ResizeObserver(scheduleResize);
    observer.observe(container);
    return () => {
      observer.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  const getCoords = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    saveSnapshot();
    isDrawingRef.current = true;
    const pt = getCoords(e);
    lastPointRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,1)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      setHasInk(true);
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCoords(e);

    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = 22;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = color;
      setHasInk(true);
    }
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const prev = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    ctx.globalCompositeOperation = 'source-over';
    ctx.putImageData(prev, 0, 0);
    setCanUndo(historyRef.current.length > 0);
  };

  const handleCheckRoughWork = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !currentQuestion) return;
    if (!hasInk) {
      setCheckError('Write a few steps on the scratchpad first, then check your work.');
      return;
    }
    if (!geminiAvailable) {
      setCheckError('Rough-work checking uses Gemini Vision (available when the server API key is set).');
      return;
    }

    setCheckingWork(true);
    setCheckError('');
    setWorkFeedback(null);

    try {
      // Composite transparent ink canvas onto crisp white background for high OCR accuracy
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = Math.min(1024, canvas.width);
      exportCanvas.height = Math.round((canvas.height / canvas.width) * exportCanvas.width);
      const exCtx = exportCanvas.getContext('2d');
      if (!exCtx) throw new Error('Could not export scratchpad.');
      exCtx.fillStyle = '#ffffff';
      exCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
      exCtx.drawImage(canvas, 0, 0, exportCanvas.width, exportCanvas.height);
      const dataUrl = exportCanvas.toDataURL('image/jpeg', 0.86);
      const base64 = dataUrl.split(',')[1] || '';

      const result = await checkScratchpadWork({
        imageBase64: base64,
        question: currentQuestion,
        submitted,
      });
      setWorkFeedback(result);
    } catch (err) {
      setCheckError(
        err instanceof Error ? err.message : 'Could not check your rough work right now.'
      );
    } finally {
      setCheckingWork(false);
    }
  };

  const cyclePaper = () => {
    setPaperMode((m) => (m === 'grid' ? 'ruled' : m === 'ruled' ? 'blank' : 'grid'));
  };

  const paperClass =
    paperMode === 'grid'
      ? 'scratchpad-grid'
      : paperMode === 'ruled'
        ? 'scratchpad-ruled'
        : 'scratchpad-blank';

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap shrink-0">
            Scratchpad
          </span>
          <div className="flex items-center gap-1.5" role="group" aria-label="Pen colors">
            {PEN_COLORS.map((c) => {
              const active = tool === 'pen' && color === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  title={c.name}
                  aria-label={`${c.name} pen`}
                  onClick={() => {
                    setColor(c.value);
                    setTool('pen');
                  }}
                  className={`w-5 h-5 rounded-full transition-transform shrink-0 ${
                    active ? 'scale-110 ring-2 ring-offset-2 ring-slate-500' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTool('pen');
                setLineWidth(3);
              }}
              className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tool === 'pen' && lineWidth === 3
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Fine
            </button>
            <button
              type="button"
              onClick={() => {
                setTool('pen');
                setLineWidth(6);
              }}
              className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tool === 'pen' && lineWidth === 6
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Thick
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTool((t) => (t === 'eraser' ? 'pen' : 'eraser'))}
            aria-pressed={tool === 'eraser'}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              tool === 'eraser'
                ? 'bg-rose-50 border-rose-300 text-rose-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            Eraser
          </button>

          <button
            type="button"
            onClick={cyclePaper}
            title="Switch paper background"
            aria-label="Switch paper background"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            {paperMode === 'grid' && <Grid className="w-3.5 h-3.5" />}
            {paperMode === 'ruled' && <AlignJustify className="w-3.5 h-3.5" />}
            {paperMode === 'blank' && <Square className="w-3.5 h-3.5" />}
            <span className="capitalize">{paperMode}</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            title="Undo"
            aria-label="Undo last stroke"
            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors shrink-0"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={clearCanvas}
            title="Clear scratchpad"
            aria-label="Clear scratchpad"
            className="p-1.5 rounded-lg bg-white border border-slate-200 text-rose-700 hover:bg-rose-50 transition-colors shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Drawing Surface */}
      <div
        ref={containerRef}
        className={`relative flex-1 min-h-[340px] lg:min-h-0 overflow-hidden ${paperClass} touch-none`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`absolute inset-0 w-full h-full block ${
            tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
          }`}
        />

        {!hasInk && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <p className="text-sm text-slate-400 font-medium text-center max-w-xs">
              Write rough steps here, then click Check my work for step-by-step feedback.
            </p>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-3 right-3 text-xs font-medium text-slate-400 bg-white/85 px-2 py-0.5 rounded-md border border-slate-200/70 tabular-nums">
          {questionLabel}
        </div>
      </div>

      {/* Mathpix-style Check My Rough Work Bar */}
      <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 space-y-2.5">
        {checkError && (
          <div className="flex items-start justify-between gap-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            <span>{checkError}</span>
            <button
              type="button"
              onClick={() => setCheckError('')}
              aria-label="Dismiss message"
              className="text-amber-700 hover:text-amber-950"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {workFeedback && (
          <div
            className={`rounded-xl border p-3 text-xs leading-relaxed animate-settle ${
              workFeedback.status === 'on_track'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : workFeedback.status === 'small_mistake'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-slate-100 border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 font-bold">
                {workFeedback.status === 'on_track' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                )}
                {workFeedback.status === 'small_mistake' && (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                )}
                {workFeedback.status === 'unclear' && (
                  <HelpCircle className="w-3.5 h-3.5 text-slate-600" />
                )}
                {workFeedback.status === 'on_track'
                  ? 'Looks on track'
                  : workFeedback.status === 'small_mistake'
                    ? 'Double-check a step'
                    : 'Hard to read'}
              </span>
              <button
                type="button"
                onClick={() => setWorkFeedback(null)}
                aria-label="Close feedback"
                className="opacity-60 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] opacity-80 mb-1">Read: {workFeedback.readSteps}</p>
            <p className="font-medium">{workFeedback.feedback}</p>
          </div>
        )}

        <button
          type="button"
          disabled={checkingWork || !hasInk || !currentQuestion}
          onClick={handleCheckRoughWork}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-semibold transition-colors whitespace-nowrap"
        >
          <ScanEye className="w-4 h-4" />
          {checkingWork ? 'Reading your rough work...' : 'Check my rough work'}
        </button>
      </div>
    </div>
  );
}
