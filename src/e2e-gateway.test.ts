import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { TtsClient } from "./tts-client.js";
import { loadConfigFromEnv } from "./config.js";
import { ServiceRegistry, proxyToService } from "./registry.js";
import { meterAfterRequest } from "./token-economics.js";

/** Minimal in-test TTS for e2e (no sibling repo import). */
function startMockTts(initialBalance: number): {
  server: Server;
  poolId: string;
  port: number;
} {
  const poolId = "00000000-0000-4000-8000-000000000001";
  let balance = initialBalance;
  const usageKeys = new Set<string>();
  const port = 18_092;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };

    if (url.pathname === `/v1/pools/${poolId}/authorize` && req.method === "POST") {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = JSON.parse(Buffer.concat(chunks).toString() || "{}") as {
        estimated_tokens: number;
      };
      const ok = balance >= (body.estimated_tokens ?? 0);
      send(ok ? 200 : 402, {
        authorized: ok,
        request_id: "req-mock-1",
        ceiling_tokens: body.estimated_tokens,
      });
      return;
    }

    if (url.pathname === `/v1/pools/${poolId}/balance`) {
      send(200, { balance_tokens: balance });
      return;
    }

    if (url.pathname === "/v1/usage" && req.method === "POST") {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = JSON.parse(Buffer.concat(chunks).toString()) as {
        idempotency_key: string;
        tokens?: number;
      };
      if (usageKeys.has(body.idempotency_key)) {
        send(200, {
          debited: false,
          duplicate: true,
          cost_tokens: body.tokens ?? 10,
          balance_tokens: balance,
          usage_id: "dup",
        });
        return;
      }
      usageKeys.add(body.idempotency_key);
      const cost = body.tokens ?? 10;
      balance -= cost;
      send(200, {
        debited: true,
        duplicate: false,
        cost_tokens: cost,
        balance_tokens: balance,
        usage_id: "u1",
      });
      return;
    }

    send(404, { error: "not_found" });
  });

  return { server, poolId, port };
}

describe("gateway e2e smoke with TTS", () => {
  let mock: ReturnType<typeof startMockTts>;

  before(async () => {
    mock = startMockTts(1000);
    await new Promise<void>((r) => mock.server.listen(mock.port, r));
  });

  after(() => mock.server.close());

  it("metered li-mail stub debits pool via TTS", async () => {
    const tts = new TtsClient(`http://127.0.0.1:${mock.port}`);
    const cfg = loadConfigFromEnv();
    const reg = new ServiceRegistry(cfg);

    const auth = await tts.authorize(mock.poolId, {
      product_id: "li-mail",
      operation: "mail_summarize",
      estimated_tokens: 50,
    });
    assert.equal(auth.authorized, true);

    const upstream = await proxyToService(reg, "li-mail", "/inbox");
    assert.equal(upstream.status, 200);

    await meterAfterRequest(tts, {
      poolId: mock.poolId,
      productId: "li-mail",
      operation: "mail_summarize",
      tokens: 50,
      idempotencyKey: "gw-e2e-1",
      requestId: auth.request_id,
      latencyMs: 5,
    });

    const balance = await tts.getBalance(mock.poolId);
    assert.equal(balance, 950);
  });
});
