"use client";

import { useEffect, useRef } from "react";
import type { PressedControlId } from "@/hooks/usePresetPlayer";
import { clamp, OCTAVE_LEVELS, type BuiltChord } from "@/lib/chords";
import { playKnobClick, type ChordEngine } from "@/lib/sound";

export const KEY_BINDINGS = ["a", "s", "d", "f", "g", "h", "j"] as const;

export interface UseSynthKeyboardOptions {
  chordKeys: (BuiltChord & { key: string })[];
  sfxEnabled: boolean;
  presetPlayingRef: React.MutableRefObject<boolean>;
  flashControl: (id: PressedControlId, ms?: number) => void;
  stepMode: (delta: number) => void;
  cycleKeyRoot: () => void;
  toggleScaleType: () => void;
  setJoystickPos: (x: number, y: number) => void;
  resetJoystick: () => void;
  setOctaveIndex: React.Dispatch<React.SetStateAction<number>>;
  setVolume: React.Dispatch<React.SetStateAction<number>>;
  handleToggleMute: () => void;
  handleToggleSfx: () => void;
  handleToggleDrone: () => void;
  triggerDegreeStart: (idx: number) => void;
  triggerDegreeEnd: () => void;
  setActiveDegreeIdx: (idx: number | null) => void;
  setLatchedDegreeIdx: (idx: number | null) => void;
  getEngine: () => ChordEngine;
}

/**
 * Registers global keyboard shortcuts for pSynth:
 * - A-J: Strike pads 1-7 | Space: Chord 1 | K: HOLD latch
 * - Arrows: Chord joystick (diagonals supported) | Shift: Center (TRI)
 * - Ctrl+K: Key | Ctrl+M: Maj/Min
 * - M/O/V then -/+: Mode / Octave / Volume
 * - X: Mute | Z: SFX clicks
 */
export function useSynthKeyboard({
  chordKeys,
  sfxEnabled,
  presetPlayingRef,
  flashControl,
  stepMode,
  cycleKeyRoot,
  toggleScaleType,
  setJoystickPos,
  resetJoystick,
  setOctaveIndex,
  setVolume,
  handleToggleMute,
  handleToggleSfx,
  handleToggleDrone,
  triggerDegreeStart,
  triggerDegreeEnd,
  setActiveDegreeIdx,
  setLatchedDegreeIdx,
  getEngine,
}: UseSynthKeyboardOptions) {
  const heldArrowsRef = useRef<Set<string>>(new Set());
  const prefixRef = useRef<"m" | "o" | "v" | null>(null);
  const prefixTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (prefixTimerRef.current) clearTimeout(prefixTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const held: number[] = [];
    let shiftTappedAlone = false;

    const setPrefix = (p: "m" | "o" | "v" | null) => {
      prefixRef.current = p;
      if (prefixTimerRef.current) clearTimeout(prefixTimerRef.current);
      if (p) {
        prefixTimerRef.current = setTimeout(() => {
          prefixRef.current = null;
        }, 2500);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      if (presetPlayingRef.current) return;

      const lower = e.key.toLowerCase();

      if (e.key === "Shift") {
        if (!e.repeat) shiftTappedAlone = true;
        return;
      }
      if (shiftTappedAlone) shiftTappedAlone = false;

      if (e.ctrlKey && !e.metaKey && !e.altKey) {
        if (lower === "k") {
          e.preventDefault();
          if (!e.repeat) {
            flashControl("key");
            cycleKeyRoot();
          }
          return;
        }
        if (lower === "m") {
          e.preventDefault();
          if (!e.repeat) {
            flashControl("scale");
            toggleScaleType();
          }
          return;
        }
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const isMinus = e.key === "-" || e.key === "_";
      const isPlus = e.key === "+" || e.key === "=";

      if (prefixRef.current && (isMinus || isPlus)) {
        e.preventDefault();
        const delta = isPlus ? 1 : -1;
        const p = prefixRef.current;
        if (p === "m") {
          flashControl(delta > 0 ? "mode-next" : "mode-prev");
          stepMode(delta);
        } else if (p === "o") {
          flashControl("oct");
          setOctaveIndex((prev) => {
            const next = clamp(prev + delta, 0, OCTAVE_LEVELS.length - 1);
            if (next !== prev && sfxEnabled) playKnobClick(next / 2);
            return next;
          });
        } else if (p === "v") {
          flashControl("vol");
          setVolume((prev) => {
            const next = clamp(prev + delta * 5, 0, 100);
            if (next !== prev && sfxEnabled) playKnobClick(next / 100);
            return next;
          });
        }
        setPrefix(p);
        return;
      }

      if (e.repeat) return;

      if (
        e.key === "ArrowUp" ||
        e.key === "ArrowDown" ||
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight"
      ) {
        e.preventDefault();
        heldArrowsRef.current.add(e.key);
        const arrows = heldArrowsRef.current;
        const nx = (arrows.has("ArrowRight") ? 1 : 0) - (arrows.has("ArrowLeft") ? 1 : 0);
        const ny = (arrows.has("ArrowDown") ? 1 : 0) - (arrows.has("ArrowUp") ? 1 : 0);
        if (nx !== 0 || ny !== 0) {
          setJoystickPos(nx, ny);
        }
        return;
      }

      if (lower === "m" || lower === "o" || lower === "v") {
        e.preventDefault();
        setPrefix(lower);
        return;
      }

      if (lower === "x") {
        e.preventDefault();
        flashControl("mute");
        handleToggleMute();
        return;
      }
      if (lower === "z") {
        e.preventDefault();
        flashControl("sfx");
        handleToggleSfx();
        return;
      }
      if (lower === "k") {
        e.preventDefault();
        handleToggleDrone();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        triggerDegreeStart(0);
        return;
      }

      const idx = (KEY_BINDINGS as readonly string[]).indexOf(lower);
      if (idx !== -1) {
        e.preventDefault();
        held.push(idx);
        triggerDegreeStart(idx);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.key === "ArrowUp" ||
        e.key === "ArrowDown" ||
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight"
      ) {
        heldArrowsRef.current.delete(e.key);
        return;
      }
      if (presetPlayingRef.current) return;
      if (e.key === "Shift") {
        if (shiftTappedAlone) {
          shiftTappedAlone = false;
          resetJoystick();
        }
        return;
      }
      if (e.code === "Space") {
        triggerDegreeEnd();
        return;
      }
      const idx = (KEY_BINDINGS as readonly string[]).indexOf(e.key.toLowerCase());
      if (idx !== -1) {
        const pos = held.indexOf(idx);
        if (pos !== -1) held.splice(pos, 1);
        const fallback = held[held.length - 1];
        if (fallback !== undefined) {
          setActiveDegreeIdx(fallback);
          setLatchedDegreeIdx(fallback);
          getEngine().triggerChord(chordKeys[fallback].midis);
        } else {
          triggerDegreeEnd();
        }
      }
    };

    const onBlur = () => {
      heldArrowsRef.current.clear();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [
    chordKeys,
    cycleKeyRoot,
    flashControl,
    getEngine,
    handleToggleDrone,
    handleToggleMute,
    handleToggleSfx,
    presetPlayingRef,
    resetJoystick,
    setActiveDegreeIdx,
    setJoystickPos,
    setLatchedDegreeIdx,
    setOctaveIndex,
    setVolume,
    sfxEnabled,
    stepMode,
    toggleScaleType,
    triggerDegreeEnd,
    triggerDegreeStart,
  ]);
}
