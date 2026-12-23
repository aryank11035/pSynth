import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { ROOT_KEYS } from "../lib/chords.ts";
import { PRESET_SONGS } from "../lib/presets.ts";

const VALID_MODE_IDS = new Set(["soft", "bright", "retro", "pure", "emotional", "angelic"]);

describe("PRESET_SONGS catalog", () => {
  it("contains unique preset IDs and valid metadata", () => {
    const seen = new Set<string>();

    for (const song of PRESET_SONGS) {
      assert.ok(!seen.has(song.id), `Duplicate preset id: ${song.id}`);
      seen.add(song.id);

      assert.ok(song.title.trim().length > 0, `${song.id}: missing title`);
      assert.ok(song.bpm > 0 && song.bpm < 300, `${song.id}: invalid bpm ${song.bpm}`);
      assert.ok(
        (ROOT_KEYS as readonly string[]).includes(song.key),
        `${song.id}: unsupported root key ${song.key}`
      );
      assert.ok(song.scale === "MAJ" || song.scale === "MIN", `${song.id}: invalid scale`);
      assert.ok(VALID_MODE_IDS.has(song.modeId), `${song.id}: invalid modeId ${song.modeId}`);
      assert.ok([0, 1, 2].includes(song.octaveIndex), `${song.id}: invalid octaveIndex`);
    }
  });

  it("references existing MIDI files under public/", () => {
    for (const song of PRESET_SONGS) {
      const filePath = path.join(process.cwd(), "public", song.file.replace(/^\//, ""));
      assert.ok(existsSync(filePath), `Missing MIDI asset for ${song.id}: ${filePath}`);
    }
  });
});
