import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createGatewayHandler } from "./gateway/handler.js";
import { loadConfigFromEnv } from "./config.js";
import { TtsClient } from "./tts-client.js";

interface MockResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  writeHead(code: number, h?: Record<string, string>): void;
  end(chunk?: string): void;
}

describe("createGatewayHandler", () => {
  it("healthz and 404 paths", async () => {
    const cfg = loadConfigFromEnv();
    const tts = {
      authorize: async () => ({ authorized: true, request_id: "r", ceiling_tokens: 10 }),
    } as unknown as TtsClient;
    const handler = createGatewayHandler(cfg, tts);

    const health = await invoke(handler, "GET", "/healthz");
    assert.equal(health.status, 200);

    const missing = await invoke(handler, "GET", "/nope");
    assert.equal(missing.status, 404);
  });
});

async function invoke(
  handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>,
  method: string,
  path: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; body: string }> {
  return new Promise((resolve) => {
    const req = { method, url: path, headers } as IncomingMessage;
    const res: MockResponse = {
      statusCode: 200,
      headers: {},
      body: "",
      writeHead(code, h) {
        this.statusCode = code;
        if (h) this.headers = h;
      },
      end(chunk) {
        this.body = chunk ?? "";
        resolve({ status: this.statusCode, body: this.body });
      },
    };
    void handler(req, res as unknown as ServerResponse);
  });
}
