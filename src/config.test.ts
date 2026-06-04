import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadConfigFromEnv } from "./config.js";

describe("loadConfigFromEnv", () => {
  it("returns default TTS and service URLs", () => {
    const cfg = loadConfigFromEnv();
    assert.ok(cfg.ttsBaseUrl.includes("8090"));
    assert.equal(cfg.services["li-mail"].stub, true);
    assert.ok(cfg.services["sec-agent"].baseUrl);
  });
});
