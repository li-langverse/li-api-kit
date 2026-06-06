import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createGatewayHandler } from "../gateway/handler.js";
import { loadConfigFromEnv } from "../config.js";
import type { TtsClient } from "../tts-client.js";

describe("WP-U030 · /v1/klaut/routes discovery", () => {
  it("returns route catalog without x-pool-id", async () => {
    const tts = {
      authorize: async () => ({ authorized: true, request_id: "r1", ceiling_tokens: 10 }),
      recordUsage: async () => ({
        debited: true,
        cost_tokens: 1,
        balance_tokens: 0,
        duplicate: false,
        usage_id: "u1",
      }),
    } as unknown as TtsClient;
    const handler = createGatewayHandler(loadConfigFromEnv(), tts);
    const server = createServer((req, res) => void handler(req, res));
    await new Promise<void>((r) => server.listen(0, r));
    const port = (server.address() as { port: number }).port;

    const res = await fetch(`http://127.0.0.1:${port}/v1/klaut/routes`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { platform: string; routes: { prefix: string }[] };
    assert.equal(body.platform, "klaut.pro");
    assert.ok(body.routes.some((r) => r.prefix === "/v1/books"));
    assert.ok(body.routes.some((r) => r.prefix === "/v1/secrets"));

    server.close();
  });
});
