"use client";

import React from "react";

// Classic 7-segment bitmask: [a, b, c, d, e, f, g]
const DIGIT_SEGMENTS: Record<string, boolean[]> = {
  "0": [true, true, true, true, true, true, false],
  "1": [false, true, true, false, false, false, false],
  "2": [true, true, false, true, true, false, true],
  "3": [true, true, true, true, false, false, true],
  "4": [false, true, true, false, false, true, true],
  "5": [true, false, true, true, false, true, true],
  "6": [true, false, true, true, true, true, true],
  "7": [true, true, true, false, false, false, false],
  "8": [true, true, true, true, true, true, true],
  "9": [true, true, true, true, false, true, true],
};

const SEGMENT_PATHS = [
  "M 4 2 L 16 2 L 14 4.8 L 6 4.8 Z",
  "M 16.6 2.8 L 19 5.2 L 18 14 L 15.8 15.6 L 14.2 13.6 L 15 5.4 Z",
  "M 15.6 17 L 17.8 18.6 L 16.8 27.6 L 14.2 29.8 L 12.6 27.2 L 13.6 19 Z",
  "M 4.4 27.4 L 12.4 27.4 L 14 30.2 L 2 30.2 Z",
  "M 2.6 17 L 4.6 19 L 3.8 27.2 L 1.2 29.6 L 0.2 27.2 L 1.2 18.6 Z",
  "M 3.4 2.8 L 5.6 5.4 L 4.8 13.6 L 2.6 15.6 L 1.6 14 L 2.4 5.2 Z",
  "M 3.4 16.2 L 5.4 14.6 L 13.4 14.6 L 15.2 16.2 L 13.2 17.8 L 5.2 17.8 Z",
];

function SegmentDigit({ char, xOffset }: { char: string; xOffset: number }) {
  const segs = DIGIT_SEGMENTS[char] ?? DIGIT_SEGMENTS["0"];
  return (
    <g transform={`translate(${xOffset} 0)`}>
      {SEGMENT_PATHS.map((d, i) => (
        <path key={i} d={d} className={`seg-bar${segs[i] ? " is-on" : ""}`} />
      ))}
    </g>
  );
}

export interface SevenSegmentProps {
  code: string;
  label: string;
  rootName: string;
  scaleType: "MAJ" | "MIN";
  voicingLabel: string;
}

/**
 * Compact 2-column red LED mode display sitting beside the live waveform display.
 * Left column: mode number + name. Right column: KEY, SCL, and active chord type (CHD).
 */
export default function SevenSegment({
  code,
  label,
  rootName,
  scaleType,
  voicingLabel,
}: SevenSegmentProps) {
  const padded = code.padStart(2, "0").slice(-2);

  return (
    <div
      className="seg-window seg-grid"
      aria-label={`Mode ${padded} ${label}, key ${rootName} ${scaleType}, chord ${voicingLabel}`}
    >
      <div className="seg-col-left">
        <svg viewBox="0 0 46 32" className="seg-svg" aria-hidden="true">
          <SegmentDigit char={padded[0]} xOffset={2} />
          <SegmentDigit char={padded[1]} xOffset={24} />
        </svg>
        <span className="seg-label">{label}</span>
      </div>

      <div className="seg-col-right">
        <span className="seg-val-line">
          <span className="seg-k">KEY</span>
          <span className="seg-v">{rootName}</span>
        </span>
        <span className="seg-val-line">
          <span className="seg-k">SCL</span>
          <span className="seg-v">{scaleType}</span>
        </span>
        <span className="seg-val-line">
          <span className="seg-k">CHD</span>
          <span className="seg-v">{voicingLabel}</span>
        </span>
      </div>
    </div>
  );
}
