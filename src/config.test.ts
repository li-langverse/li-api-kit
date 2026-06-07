import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadConfigFromEnv } from "./config.js";

describe("loadConfigFromEnv", () => {
  it("returns default TTS and service URLs", () => {
    const cfg = loadConfigFromEnv();
    assert.ok(cfg.ttsBaseUrl.includes("8090"));
    assert.equal(cfg.services["li-mail"].stub, true);
    assert.equal(cfg.services["li-research"].stub, false);
    assert.ok(cfg.services["li-research"].baseUrl.includes("8085"));
    assert.ok(cfg.services["sec-agent"].baseUrl);
  });
});
