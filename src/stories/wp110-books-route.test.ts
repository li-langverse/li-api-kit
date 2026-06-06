import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createGatewayHandler } from "../gateway/handler.js";
import { loadConfigFromEnv } from "../config.js";
import type { TtsClient } from "../tts-client.js";

describe("WP-110 · /v1/books route", () => {
  it("proxies to li-books-gateway stub with li-books product", async () => {
    const debits: { product_id: string; operation: string }[] = [];
    const tts = {
      authorize: async (_poolId: string, body: { product_id: string; operation: string }) => {
        debits.push({ product_id: body.product_id, operation: body.operation });
        return { authorized: true, request_id: "r1", ceiling_tokens: 10 };
      },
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

    const chat = await fetch(`http://127.0.0.1:${port}/v1/books/chat/messages`, {
      headers: { "x-pool-id": "pool-1" },
    });
    assert.equal(chat.status, 200);
    const law = await fetch(`http://127.0.0.1:${port}/v1/books/law/search`, {
      headers: { "x-pool-id": "pool-1" },
    });
    assert.equal(law.status, 200);

    server.close();
    assert.deepEqual(debits[0], { product_id: "li-books", operation: "chat_turn" });
    assert.deepEqual(debits[1], { product_id: "li-books", operation: "law_rag_query" });
  });
});
