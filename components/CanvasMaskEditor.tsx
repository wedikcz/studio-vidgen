'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Brush, Eraser, Trash2, Check, X, RotateCcw } from 'lucide-react';

interface CanvasMaskEditorProps {
  imageDataUrl: string;
  onApplyMask: (maskDataUrl: string) => void;
  onClose: () => void;
  isBusy?: boolean;
}

export default function CanvasMaskEditor({
  imageDataUrl,
  onApplyMask,
  onClose,
  isBusy = false,
}: CanvasMaskEditorProps) {
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [brushSize, setBrushSize] = useState<number>(28);
  const [hasStroke, setHasStroke] = useState<boolean>(false);
  const isDrawingRef = useRef<boolean>(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number }>({ width: 768, height: 432 });

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = Math.max(256, img.naturalWidth || 768);
      const h = Math.max(144, img.naturalHeight || 432);
      setDims({ width: w, height: h });
    };
    img.src = imageDataUrl;
  }, [imageDataUrl]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const paintStroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(226, 59, 226, 0.72)';
    }

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
    if (tool === 'brush') setHasStroke(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;
    paintStroke(pt, pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const pt = getCanvasPoint(e);
    paintStroke(lastPointRef.current, pt);
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const clearMask = () => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const invertMask = () => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const painted = d[i + 3] > 20;
      if (painted) {
        d[i + 3] = 0;
      } else {
        d[i] = 226;
        d[i + 1] = 59;
        d[i + 2] = 226;
        d[i + 3] = 184;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    setHasStroke(true);
  };

  const handleRunInpaint = () => {
    const canvas = maskCanvasRef.current;
    if (!canvas || !hasStroke) return;
    // Export normalized binary mask (white = remove region, transparent = keep)
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvas.width;
    exportCanvas.height = canvas.height;
    const ectx = exportCanvas.getContext('2d');
    const srcCtx = canvas.getContext('2d');
    if (!ectx || !srcCtx) return;

    const src = srcCtx.getImageData(0, 0, canvas.width, canvas.height);
    const out = ectx.createImageData(canvas.width, canvas.height);
    for (let i = 0; i < src.data.length; i += 4) {
      if (src.data[i + 3] > 20) {
        out.data[i] = 255;
        out.data[i + 1] = 255;
        out.data[i + 2] = 255;
        out.data[i + 3] = 255;
      }
    }
    ectx.putImageData(out, 0, 0);
    onApplyMask(exportCanvas.toDataURL('image/png'));
  };

  return (
    <div className="flex flex-col w-full h-full bg-[#0c0c13] rounded-xl border border-[#262638] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#12121b] border-b border-[#232333]">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-white">LaMa-ONNX Object Removal</span>
          <span className="text-[11px] text-[#8d8da6]">Paint mask over objects to erase</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('brush')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
              tool === 'brush'
                ? 'bg-[#e23be2] text-white'
                : 'bg-[#1a1a27] text-[#b4b4c8] hover:text-white'
            }`}
          >
            <Brush className="w-3.5 h-3.5" />
            <span>Brush</span>
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
              tool === 'eraser'
                ? 'bg-[#7b5cff] text-white'
                : 'bg-[#1a1a27] text-[#b4b4c8] hover:text-white'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Erase</span>
          </button>
          <label className="flex items-center gap-1.5 px-2 text-[11px] text-[#9a9ab0] tabular-nums">
            <span>Size {brushSize}px</span>
            <input
              type="range"
              min={8}
              max={84}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-20 accent-[#e23be2] cursor-pointer"
            />
          </label>
          <button
            type="button"
            onClick={invertMask}
            title="Invert mask"
            className="p-1.5 rounded-md bg-[#1a1a27] text-[#b4b4c8] hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={clearMask}
            title="Clear mask"
            className="p-1.5 rounded-md bg-[#1a1a27] text-[#b4b4c8] hover:text-white cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-[260px] flex items-center justify-center bg-[#09090f] p-2 overflow-hidden">
        <div
          className="relative max-w-full max-h-full select-none"
          style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageDataUrl}
            alt="Keyframe to mask"
            className="block w-full h-full object-contain rounded-lg pointer-events-none select-none"
            draggable={false}
          />
          <canvas
            ref={maskCanvasRef}
            width={dims.width}
            height={dims.height}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="absolute inset-0 w-full h-full cursor-crosshair touch-none rounded-lg"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-3 py-2 bg-[#12121b] border-t border-[#232333]">
        <span className="text-[11px] text-[#8d8da6]">
          Uses cached Carve/LaMa-ONNX when downloaded, or fast harmonic patch recovery offline.
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1c1c2a] text-xs font-medium text-[#d4d4e4] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            disabled={!hasStroke || isBusy}
            onClick={handleRunInpaint}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#e23be2] disabled:bg-[#3a2540] disabled:text-[#8f7c96] text-xs font-semibold text-white hover:bg-[#cf30cf] cursor-pointer transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isBusy ? 'Removing...' : 'Apply Inpaint'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
