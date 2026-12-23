"use client";

import React, { useRef, useState } from "react";

export interface PresetEntry {
  id: string;
  title: string;
  file?: string;
  bpm?: number;
  key?: string;
  scale?: "MAJ" | "MIN";
  modeId?: string;
  octaveIndex?: number;
  summary?: string;
  isCustom?: boolean;
}

export interface PresetPanelProps {
  presets: PresetEntry[];
  selectedId: string;
  isPlaying: boolean;
  isLoading: boolean;
  activeChordLabel: string;
  bpm: number | null;
  summary: string | null;
  error: string | null;
  onSelect: (id: string) => void;
  onTogglePlay: () => void;
  onImportFile: (file: File) => void;
}

/**
 * Compact side panel rendered NEXT TO the synth board (not on it).
 * Lets the user pick a built-in preset or import/drop their own .mid file
 * and play/loop it live through pSynth's active voice mode, knobs, and oscilloscope.
 */
export default function PresetPanel({
  presets,
  selectedId,
  isPlaying,
  isLoading,
  activeChordLabel,
  bpm,
  summary,
  error,
  onSelect,
  onTogglePlay,
  onImportFile,
}: PresetPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const canPlay = Boolean(selectedId) && !isLoading && !error;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
    }
    e.target.value = "";
  };

  return (
    <aside
      className={`preset-panel${dragOver ? " is-drag-over" : ""}`}
      aria-label="MIDI Song Presets"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragOver) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onImportFile(file);
      }}
    >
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
          {presets.map((song) => (
            <option key={song.id} value={song.id}>
              {song.isCustom ? `★ ${song.title}` : song.title}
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

      <div className="preset-actions">
        <button
          type="button"
          className={`preset-play-btn${isPlaying ? " is-playing" : ""}`}
          disabled={!canPlay}
          onClick={onTogglePlay}
        >
          {isPlaying ? "STOP" : "PLAY"}
        </button>

        <button
          type="button"
          className="preset-import-btn"
          title="Import your own .mid / .midi file (or drag & drop here)"
          onClick={() => fileInputRef.current?.click()}
        >
          IMPORT .MID
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".mid,.midi,audio/midi,audio/x-midi"
        className="preset-file-input"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handleFileChange}
      />

      {dragOver ? (
        <p className="preset-meta is-drop">Drop .mid file to load</p>
      ) : error ? (
        <p className="preset-meta is-error">{error}</p>
      ) : summary ? (
        <p className="preset-meta">{summary}</p>
      ) : (
        <p className="preset-meta">Pick a preset or drop .mid</p>
      )}
    </aside>
  );
}
