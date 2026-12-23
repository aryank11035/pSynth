"use client";

import React from "react";
import { PRESET_SONGS } from "@/lib/presets";

export interface PresetPanelProps {
  selectedId: string;
  isPlaying: boolean;
  isLoading: boolean;
  activeChordLabel: string;
  bpm: number | null;
  summary: string | null;
  error: string | null;
  onSelect: (id: string) => void;
  onTogglePlay: () => void;
}

/**
 * Compact side panel rendered NEXT TO the synth board (not on it).
 * Lets the user pick a Standard MIDI File (.mid) preset and play/loop it
 * live through pSynth's active voice mode, knobs, and oscilloscope.
 */
export default function PresetPanel({
  selectedId,
  isPlaying,
  isLoading,
  activeChordLabel,
  bpm,
  summary,
  error,
  onSelect,
  onTogglePlay,
}: PresetPanelProps) {
  const canPlay = Boolean(selectedId) && !isLoading && !error;

  return (
    <aside className="preset-panel" aria-label="MIDI Song Presets">
      <div className="preset-header">
        <span className="preset-title">PRESETS</span>
        <span className="preset-badge">MIDI</span>
      </div>

      <label className="preset-field">
        <select
          className="preset-select"
          value={selectedId}
          aria-label="Select preset song"
          onChange={(e) => onSelect(e.target.value)}
        >
          <option value="">— Select song —</option>
          {PRESET_SONGS.map((song) => (
            <option key={song.id} value={song.id}>
              {song.title}
            </option>
          ))}
        </select>
      </label>

      <div className="preset-readout" aria-live="polite">
        <span className="preset-readout-k">{isPlaying ? "NOW" : "BPM"}</span>
        <span className="preset-readout-v">
          {isLoading
            ? "LOAD..."
            : isPlaying
            ? activeChordLabel || "…"
            : bpm
            ? `${bpm}`
            : "--"}
        </span>
      </div>

      <button
        type="button"
        className={`preset-play-btn${isPlaying ? " is-playing" : ""}`}
        disabled={!canPlay}
        onClick={onTogglePlay}
      >
        {isPlaying ? "STOP" : "PLAY"}
      </button>

      {error ? (
        <p className="preset-meta is-error">{error}</p>
      ) : summary ? (
        <p className="preset-meta">{summary}</p>
      ) : (
        <p className="preset-meta">Loops through live synth</p>
      )}
    </aside>
  );
}
