import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { TtsClient } from "./tts-client.js";
import { withTokenEconomics } from "./token-economics.js";
import type { IncomingMessage, ServerResponse } from "node:http";

class MockRes extends EventEmitter {
  statusCode = 200;
  headers: Record<string, string | string[]> = {};
  body = "";
  writableEnded = false;
  writeHead(code: number, headers?: Record<string, string>) {
    this.statusCode = code;
    if (headers) this.headers = headers;
  }
  end(chunk?: string) {
    this.body = chunk ?? "";
    this.writableEnded = true;
    this.emit("finish");
  }
}

describe("withTokenEconomics", () => {
  it("returns 401 when pool id missing", async () => {
    const tts = new TtsClient("http://127.0.0.1:1");
    const wrapped = withTokenEconomics(
      {
        tts,
        productId: "li-mail",
        operation: "mail_summarize",
        resolvePoolId: () => null,
      },
      async (_req, res) => {
        res.end("ok");
      }
    );
    const req = { headers: {} } as IncomingMessage;
    const res = new MockRes() as unknown as ServerResponse;
    await wrapped(req, res);
    assert.equal(res.statusCode, 401);
  });
});

describe("TtsClient errors", () => {
  it("throws on failed usage", async () => {
    const tts = new TtsClient("http://127.0.0.1:1");
    await assert.rejects(
      async () => {
        await tts.recordUsage({
          pool_id: "p",
          product_id: "sec-agent",
          operation: "infer",
          idempotency_key: "k",
        });
      },
      (err: Error) => err.message.includes("tts_usage_failed") || err.message.includes("fetch failed")
    );
  });
});
