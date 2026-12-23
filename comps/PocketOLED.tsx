"use client";

import React, { useEffect, useRef } from "react";

export interface PocketOLEDProps {
  modeColor: string;
  getTimeDomainData: (target: Uint8Array<ArrayBuffer>) => boolean;
}

/**
 * Real-time 60fps Web Audio oscilloscope display inside the flush black LCD.
 * Uses rising zero-crossing trigger stabilization so actual polyphonic chord
 * waveforms read clearly without jitter or fake amplitude stretching.
 */
export default function PocketOLED({
  modeColor,
  getTimeDomainData,
}: PocketOLEDProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!bufferRef.current) {
      bufferRef.current = new Uint8Array(new ArrayBuffer(1024));
    }
    const buf = bufferRef.current;

    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const draw = () => {
      resize();
      const w = canvas.width;
      const h = canvas.height;
      const mid = h / 2;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Subtle phosphor persistence trail
      ctx.fillStyle = "rgba(12, 15, 16, 0.34)";
      ctx.fillRect(0, 0, w, h);

      // Faint dashed center reference line
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
      ctx.lineWidth = Math.max(1, dpr * 0.8);
      ctx.setLineDash([4 * dpr, 5 * dpr]);
      ctx.beginPath();
      ctx.moveTo(0, mid);
      ctx.lineTo(w, mid);
      ctx.stroke();
      ctx.restore();

      const hasSignal = getTimeDomainData(buf);

      ctx.save();
      ctx.strokeStyle = modeColor;
      ctx.lineWidth = Math.max(1.8, 2.0 * dpr);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.shadowColor = modeColor;
      ctx.shadowBlur = hasSignal ? 5 * dpr : 0;

      ctx.beginPath();
      if (hasSignal) {
        // Trigger on first rising zero-crossing so real waves lock cleanly
        let triggerIdx = 0;
        for (let i = 1; i < buf.length - 256; i++) {
          if (buf[i - 1] < 128 && buf[i] >= 128) {
            triggerIdx = i;
            break;
          }
        }

        const sampleCount = Math.min(512, buf.length - triggerIdx);
        const maxAmp = h * 0.42;

        for (let i = 0; i < sampleCount; i++) {
          const x = (i / (sampleCount - 1)) * w;
          // Normalize unsigned byte (0..255) around 128
          const norm = (buf[triggerIdx + i] - 128) / 128;
          // Mild auto-scale so quiet SOFT/PURE chords are still clearly visible
          const y = mid - Math.max(-1, Math.min(1, norm * 2.2)) * maxAmp;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      } else {
        // Clean calm standby flatline when silent
        ctx.globalAlpha = 0.65;
        ctx.moveTo(0, mid);
        ctx.lineTo(w, mid);
      }
      ctx.stroke();
      ctx.restore();

      rafId = requestAnimationFrame(draw);
    };

    // Initial solid clear
    ctx.fillStyle = "#0c0f10";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [getTimeDomainData, modeColor]);

  return (
    <div className="gb-lcd" aria-label="Waveform display">
      <canvas ref={canvasRef} className="gb-lcd-wave" aria-hidden="true" />
    </div>
  );
}
