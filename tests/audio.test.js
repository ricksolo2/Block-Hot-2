import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { AUDIO_SOURCES } from "../src/v2/core/AudioBus.js";

test("every encoded browser audio URL resolves to a checked-in file", () => {
  for (const source of Object.values(AUDIO_SOURCES)) {
    const url = new URL(source, "http://localhost:4173");
    const localPath = decodeURIComponent(url.pathname).replace(/^\//, "");
    assert.equal(url.hash, "", `${source} must not create a URL fragment`);
    assert.equal(fs.existsSync(localPath), true, `${localPath} is missing`);
  }
});
