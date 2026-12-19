import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { AlignJustify, Eraser, Grid, Square, Trash2, Undo2 } from 'lucide-react';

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
}

export default function ScratchpadCanvas({ questionLabel }: ScratchpadCanvasProps) {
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
      // Ignore if canvas context is temporarily unavailable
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
  }, [saveSnapshot]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(rect.width * dpr);
      const targetH = Math.floor(rect.height * dpr);
      if (canvas.width === targetW && canvas.height === targetH) return;

      let preserved: HTMLCanvasElement | null = null;
      if (canvas.width > 0 && canvas.height > 0) {
        preserved = document.createElement('canvas');
        preserved.width = canvas.width;
        preserved.height = canvas.height;
        const pCtx = preserved.getContext('2d');
        pCtx?.drawImage(canvas, 0, 0);
      }

      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (preserved) {
        ctx.drawImage(preserved, 0, 0, rect.width, rect.height);
      }
      historyRef.current = [];
      setCanUndo(false);
    };

    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(container);
    return () => observer.disconnect();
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
        <div className="flex items-center gap-2.5">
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
                  className={`w-6 h-6 rounded-full transition-transform shrink-0 ${
                    active ? 'scale-110 ring-2 ring-offset-2 ring-slate-500' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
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

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool((t) => (t === 'eraser' ? 'pen' : 'eraser'))}
            aria-pressed={tool === 'eraser'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-rose-700 hover:bg-rose-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Drawing Surface */}
      <div
        ref={containerRef}
        className={`relative flex-1 min-h-[380px] lg:min-h-[500px] ${paperClass} touch-none`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-full block ${
            tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
          }`}
        />

        {!hasInk && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <p className="text-sm text-slate-400 font-medium text-center max-w-xs">
              Work out rough steps here using your mouse or trackpad.
            </p>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-3 right-3 text-xs font-medium text-slate-400 bg-white/85 px-2.5 py-1 rounded-md border border-slate-200/70 tabular-nums">
          {questionLabel}
        </div>
      </div>
    </div>
  );
}
