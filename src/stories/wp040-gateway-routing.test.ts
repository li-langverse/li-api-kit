import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { createGatewayHandler } from "../gateway/handler.js";
import { loadConfigFromEnv } from "../config.js";
import { TtsClient } from "../tts-client.js";

/** WP-040 US: multi-product gateway routes with TTS metering */
describe("WP-040 · gateway multi-product routing", () => {
  let ttsServer: Server;
  let researchServer: Server;
  let gwServer: Server;
  let poolId: string;
  let balance = 1000;
  const ttsPort = 18_093;
  const researchPort = 18_095;
  const gwPort = 18_094;

  before(async () => {
    poolId = "00000000-0000-4000-8000-000000000099";
    const usageKeys = new Set<string>();

    ttsServer = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://localhost");
      const send = (status: number, body: unknown) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(body));
      };
      if (url.pathname.endsWith("/authorize") && req.method === "POST") {
        send(200, { authorized: true, request_id: "r1", ceiling_tokens: 10 });
        return;
      }
      if (url.pathname.endsWith("/balance")) {
        send(200, { balance_tokens: balance });
        return;
      }
      if (url.pathname === "/v1/usage" && req.method === "POST") {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const body = JSON.parse(Buffer.concat(chunks).toString()) as {
          idempotency_key: string;
        };
        if (!usageKeys.has(body.idempotency_key)) {
          usageKeys.add(body.idempotency_key);
          balance -= 10;
        }
        send(200, {
          debited: true,
          cost_tokens: 10,
          balance_tokens: balance,
          duplicate: false,
          usage_id: "u1",
        });
        return;
      }
      send(404, { error: "not_found" });
    });
    await new Promise<void>((r) => ttsServer.listen(ttsPort, r));

    researchServer = createServer((req, res) => {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (url.pathname === "/papers/search" && req.method === "POST") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ hits: [{ id: "paper-1", title: "Test paper" }] }));
        return;
      }
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "not_found" }));
    });
    await new Promise<void>((r) => researchServer.listen(researchPort, r));

    const cfg = loadConfigFromEnv();
    cfg.ttsBaseUrl = `http://127.0.0.1:${ttsPort}`;
    cfg.services["li-research"].baseUrl = `http://127.0.0.1:${researchPort}`;
    const handler = createGatewayHandler(cfg, new TtsClient(cfg.ttsBaseUrl));
    gwServer = createServer((req, res) => void handler(req, res));
    await new Promise<void>((r) => gwServer.listen(gwPort, r));
  });

  after(() => {
    ttsServer.close();
    researchServer.close();
    gwServer.close();
  });

  it("routes /v1/mail to li-mail stub with pool header", async () => {
    const res = await fetch(`http://127.0.0.1:${gwPort}/v1/mail/inbox`, {
      headers: { "x-pool-id": poolId, "x-idempotency-key": "gw-wp040-1" },
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.service, "li-mail");
    assert.equal(balance, 990);
  });

  it("401 without x-pool-id", async () => {
    const res = await fetch(`http://127.0.0.1:${gwPort}/v1/search/q`);
    assert.equal(res.status, 401);
  });

  it("routes /v1/research to li-research-gateway upstream", async () => {
    const res = await fetch(`http://127.0.0.1:${gwPort}/v1/research/papers/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-pool-id": poolId,
        "x-idempotency-key": "gw-wp040-research-1",
      },
      body: JSON.stringify({ q: "quantum", limit: 5 }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as { hits: { id: string }[] };
    assert.equal(json.hits[0]?.id, "paper-1");
    assert.equal(balance, 980);
  });
});
