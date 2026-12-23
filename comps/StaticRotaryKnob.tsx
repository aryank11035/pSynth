"use client";

import React, { useId, useMemo, useRef, useState } from "react";
import { clamp } from "@/lib/chords";
import { playKnobClick } from "@/lib/sound";

function round(n: number, dec = 3): number {
  const f = Math.pow(10, dec);
  const v = Math.round(n * f) / f;
  return Object.is(v, -0) ? 0 : v;
}

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: round(cx + r * Math.cos(rad)),
    y: round(cy + r * Math.sin(rad)),
  };
}

export interface StaticRotaryKnobProps {
  label: string;
  readout: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
  ticks?: number;
  tickLabels?: [string, string, string];
  muted?: boolean;
  keyPulse?: boolean;
  visualAngleOffset?: number;
  soundEnabled: boolean;
  onChange: (next: number) => void;
}

/**
 * Accessible analog rotary knob with static printed tick marks.
 * Supports pointer vertical drag, mouse wheel, arrow keys, and double-click reset.
 */
export default function StaticRotaryKnob({
  label,
  readout,
  value,
  min,
  max,
  step = 1,
  defaultValue,
  ticks = 11,
  tickLabels,
  muted = false,
  keyPulse = false,
  visualAngleOffset = 0,
  soundEnabled,
  onChange,
}: StaticRotaryKnobProps) {
  const gradId = useId();
  const dragRef = useRef<{ y: number; startVal: number } | null>(null);
  const lastStepRef = useRef<number>(-1);
  const [dragging, setDragging] = useState(false);

  const minAngle = -135;
  const maxAngle = 135;
  const ratio = clamp((value - min) / (max - min), 0, 1);
  const angle = round(
    clamp(minAngle + ratio * (maxAngle - minAngle) + visualAngleOffset, minAngle, maxAngle),
    2
  );

  const tickMarks = useMemo(() => {
    return Array.from({ length: ticks }, (_, i) => {
      const t = i / Math.max(1, ticks - 1);
      const deg = minAngle + t * (maxAngle - minAngle);
      const major = i === 0 || i === ticks - 1 || i === Math.floor((ticks - 1) / 2);
      const inner = polar(50, 50, major ? 38 : 40, deg);
      const outer = polar(50, 50, major ? 46 : 44.5, deg);
      return { i, major, x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y };
    });
  }, [ticks]);

  const knurls = useMemo(() => {
    const count = 18;
    return Array.from({ length: count }, (_, i) => {
      const deg = (i / count) * 360;
      const p1 = polar(50, 50, 27.5, deg);
      const p2 = polar(50, 50, 32.5, deg);
      return { i, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    });
  }, []);

  const commitValue = (rawNext: number) => {
    const snapped = clamp(Math.round(rawNext / step) * step, min, max);
    if (snapped !== lastStepRef.current) {
      lastStepRef.current = snapped;
      if (soundEnabled) playKnobClick((snapped - min) / (max - min));
    }
    onChange(snapped);
  };

  return (
    <div className="gb-knob-unit">
      <div className="gb-knob-dial-wrap">
        {tickLabels && (
          <>
            <span className="gb-tick-lbl lbl-top">{tickLabels[1]}</span>
            <span className="gb-tick-lbl lbl-bl">{tickLabels[0]}</span>
            <span className="gb-tick-lbl lbl-br">{tickLabels[2]}</span>
          </>
        )}

        <div
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={readout}
          className={`gb-vol-knob${dragging ? " is-dragging" : ""}${keyPulse ? " is-key-pressed" : ""}`}
          title={`Drag up/down, scroll, or double-click to reset ${label}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = { y: e.clientY, startVal: value };
            lastStepRef.current = value;
            setDragging(true);
          }}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            const dy = dragRef.current.y - e.clientY;
            const range = max - min;
            const pixels = range <= 3 ? 90 : 140;
            commitValue(dragRef.current.startVal + (dy / pixels) * range);
          }}
          onPointerUp={(e) => {
            if (!dragRef.current) return;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            dragRef.current = null;
            setDragging(false);
          }}
          onPointerCancel={() => {
            dragRef.current = null;
            setDragging(false);
          }}
          onWheel={(e) => {
            e.preventDefault();
            commitValue(value + (e.deltaY < 0 ? step : -step));
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              commitValue(value + step);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              commitValue(value - step);
            }
          }}
          onDoubleClick={() => {
            if (soundEnabled) playKnobClick((defaultValue - min) / (max - min));
            onChange(defaultValue);
          }}
        >
          <svg viewBox="0 0 100 100" className="gb-vol-svg" aria-hidden="true">
            {tickMarks.map((tm) => (
              <line
                key={tm.i}
                x1={tm.x1}
                y1={tm.y1}
                x2={tm.x2}
                y2={tm.y2}
                stroke="#6b675f"
                strokeWidth={tm.major ? 2.8 : 1.9}
                strokeLinecap="round"
              />
            ))}

            <circle cx={50} cy={50} r={34} fill="#25272d" stroke="#7d7a74" strokeWidth={1.5} />

            <g
              style={{
                transform: `rotate(${angle}deg)`,
                transformBox: "view-box",
                transformOrigin: "50% 50%",
                transition: dragging
                  ? "none"
                  : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <circle cx={50} cy={50} r={32.5} fill="#2f3138" stroke="#18191e" strokeWidth={1.2} />
              {knurls.map((k) => (
                <line
                  key={k.i}
                  x1={k.x1}
                  y1={k.y1}
                  x2={k.x2}
                  y2={k.y2}
                  stroke="#494c56"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              ))}
              <circle
                cx={50}
                cy={50}
                r={24.5}
                fill={`url(#${gradId})`}
                stroke="#14151a"
                strokeWidth={1.2}
              />
              <line
                x1={50}
                y1={27}
                x2={50}
                y2={39}
                stroke={muted ? "#71717a" : "#e6e4de"}
                strokeWidth={3.4}
                strokeLinecap="round"
              />
            </g>

            <defs>
              <radialGradient id={gradId} cx="36%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#52555f" />
                <stop offset="58%" stopColor="#2c2e35" />
                <stop offset="100%" stopColor="#17181d" />
              </radialGradient>
            </defs>
          </svg>
        </div>
      </div>

      <span className="gb-ctrl-caption">{label}</span>
    </div>
  );
}
