# pSynth

A compact horizontal pocket chord synthesizer built with Next.js and the Web Audio API, inspired by classic DMG-01 hardware and HiChord chord workflows.

## Features

- **6 Sound Modes** (`01`–`06` on the 7-segment display): `SOFT`, `BRIGHT`, `RETRO`, `PURE`, `EMOTIONAL`, `ANGELIC`
- **8 Chord Voicings** via the 8-direction chord joystick: `TRI` (center), `7TH` (↑), `SUS4` (→), `SUS2` (←), `ADD9` (↓), `6TH` (↗), `9TH` (↘), `DIM` (↙)
- **Diatonic Key & Scale**: Cycle root notes (`C`–`B`) and toggle `MAJ` / `MIN` with automatic chord rebuilding
- **Playable 4×2 Strike Pads**: 7 diatonic chord pads + green `HOLD` latch pad (live re-voicing when mode, key, scale, voicing, or octave changes)
- **Live Waveform Display**: Real-time 60fps HiDPI oscilloscope powered by `AnalyserNode`
- **Web Audio Engine** (`lib/sound.js`):
  - Per-note stereo panning (`StereoPannerNode`)
  - Per-chord low-pass filter envelope (`BiquadFilterNode`)
  - Shared subtle vibrato LFO tailored per mode
  - Human-like chord strum staggering, `tanh` soft-clipper, bus compressor, and stereo algorithmic reverb
  - Tactile mechanical click SFX (`MUTE` and `SFX` switches)

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `A` – `J` | Trigger chord pads 1–7 |
| `K` | Toggle `HOLD` latch |
| `Space` | Trigger chord pad 1 |
| `Arrow keys` | Move chord joystick (supports diagonals, e.g. `↑` + `→` → `6TH`) |
| `Shift` *(tap)* | Reset chord joystick to center (`TRI`) |
| `Ctrl` + `K` | Cycle root key (`C`–`B`) |
| `Ctrl` + `M` | Toggle `MAJ` / `MIN` |
| `M` then `−` / `+` | Previous / next sound mode |
| `O` then `−` / `+` | Octave down / up (`LOW` / `MID` / `HIGH`) |
| `V` then `−` / `+` | Volume down / up |
| `X` | Toggle `MUTE` |
| `Z` | Toggle mechanical `SFX` clicks |

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Build

```bash
npm run build
npm start
```

## Tech Stack

- **Next.js 16** (App Router, Turbopack)
- **React 19** + **TypeScript**
- **Web Audio API** (zero external audio assets)
