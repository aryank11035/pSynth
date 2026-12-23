"use client";

import React, { useRef } from "react";
import { CHORD_VOICINGS, clamp, joystickToVoicingIndex, type JoyPos } from "@/lib/chords";
import { playKnobClick } from "@/lib/sound";

const JOY_DOTS: readonly { cls: string; x: number; y: number }[] = [
  { cls: "dot-n", x: 0, y: -1 },
  { cls: "dot-s", x: 0, y: 1 },
  { cls: "dot-w", x: -1, y: 0 },
  { cls: "dot-e", x: 1, y: 0 },
  { cls: "dot-ne", x: 1, y: -1 },
  { cls: "dot-se", x: 1, y: 1 },
  { cls: "dot-sw", x: -1, y: 1 },
  { cls: "dot-nw", x: -1, y: -1 },
];

export interface ChordJoystickProps {
  joyPos: JoyPos;
  voicingLabel: string;
  keyPulse: boolean;
  soundEnabled: boolean;
  onChange: (pos: JoyPos) => void;
  onReset: () => void;
}

/**
 * 8-direction chord voicing joystick snapping cleanly across a 3x3 grid.
 * Drag to pick a voicing; double-click (or press Shift) to reset to center (TRI).
 */
export default function ChordJoystick({
  joyPos,
  voicingLabel,
  keyPulse,
  soundEnabled,
  onChange,
  onReset,
}: ChordJoystickProps) {
  const dragRef = useRef<{ cx: number; cy: number; r: number } | null>(null);
  const lastPosRef = useRef<JoyPos>(joyPos);
  lastPosRef.current = joyPos;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      r: rect.width * 0.34,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    const nx = clamp(Math.round((e.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.22)), -1, 1);
    const ny = clamp(Math.round((e.clientY - (rect.top + rect.height / 2)) / (rect.width * 0.22)), -1, 1);
    lastPosRef.current = { x: nx, y: ny };
    onChange({ x: nx, y: ny });
    if (soundEnabled) playKnobClick(joystickToVoicingIndex(nx, ny) / (CHORD_VOICINGS.length - 1));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const { cx, cy, r } = dragRef.current;
    const nx = clamp(Math.round((e.clientX - cx) / (r * 0.7)), -1, 1);
    const ny = clamp(Math.round((e.clientY - cy) / (r * 0.7)), -1, 1);
    if (nx !== lastPosRef.current.x || ny !== lastPosRef.current.y) {
      lastPosRef.current = { x: nx, y: ny };
      if (soundEnabled) playKnobClick(joystickToVoicingIndex(nx, ny) / (CHORD_VOICINGS.length - 1));
      onChange({ x: nx, y: ny });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  return (
    <div className="gb-joy-unit">
      <div
        role="group"
        aria-label={`Chord joystick: ${voicingLabel}`}
        className={`gb-joy-well${keyPulse ? " is-key-pressed" : ""}`}
        title="Arrow keys or drag to pick chord (8 types) • Shift resets to center (TRI)"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={onReset}
      >
        {JOY_DOTS.map((dot) => (
          <span
            key={dot.cls}
            className={`gb-joy-dot ${dot.cls}${joyPos.x === dot.x && joyPos.y === dot.y ? " is-active" : ""}`}
            aria-hidden="true"
          />
        ))}
        <div
          className="gb-joy-cap"
          style={{
            transform: `translate(${Math.round(joyPos.x * 220) / 10}px, ${Math.round(joyPos.y * 220) / 10}px)`,
          }}
        >
          <span className="gb-joy-dish" />
        </div>
      </div>
      <span className="gb-joy-readout">{voicingLabel}</span>
    </div>
  );
}
