"use client";

import React from "react";

export interface ExtensionPadItem {
  extIdx: number;
  tag: string;
  label: string;
  midis: number[];
  kind: "borrowed" | "lift" | "bass";
  keyBind: string;
}

export interface ExtensionBoardProps {
  pads: ExtensionPadItem[];
  activeExtIdx: number | null;
  locked: boolean;
  onPadDown: (idx: number) => void;
  onPadEnter: (idx: number) => void;
}

/**
 * Modular 8-pad Extension Board docked below the main pSynth chassis.
 * Adds borrowed chords (III, iv, bVI, bVII in MAJ / V, IV, ii, bII in MIN),
 * octave-up chorus lifts (I↑, IV↑, V↑), and a deep root BASS power pad.
 */
export default function ExtensionBoard({
  pads,
  activeExtIdx,
  locked,
  onPadDown,
  onPadEnter,
}: ExtensionBoardProps) {
  return (
    <section
      className={`ext-board${locked ? " is-preset-locked" : ""}`}
      aria-label="pSynth 8-Pad Extension Board"
      aria-disabled={locked}
    >
      <div className="ext-header">
        <span className="ext-title">EXTENSION</span>
        <span className="ext-badge">8 PADS</span>
      </div>

      <div className="ext-pad-bay" role="group" aria-label="Extension strike pads">
        {pads.map((pad) => {
          const isPressed = activeExtIdx === pad.extIdx;
          return (
            <button
              key={pad.extIdx}
              type="button"
              className={`gb-strike-pad ext-strike-pad is-${pad.kind}${isPressed ? " is-pressed" : ""}`}
              aria-label={`Play extension pad ${pad.tag} (${pad.label})`}
              aria-pressed={isPressed}
              title={`${pad.label} (Key ${pad.keyBind.toUpperCase()})`}
              onPointerDown={(e) => {
                e.preventDefault();
                onPadDown(pad.extIdx);
              }}
              onPointerEnter={() => onPadEnter(pad.extIdx)}
            >
              <span className="gb-pad-led" aria-hidden="true" />
              <span className="ext-pad-tag">{pad.tag}</span>
              <span className="ext-pad-chord">{pad.label}</span>
              <span className="gb-pad-bind">{pad.keyBind.toUpperCase()}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
