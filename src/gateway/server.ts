import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { loadConfigFromEnv } from "../config.js";
import type { ServiceId } from "../config.js";
import { ServiceRegistry, proxyToService } from "../registry.js";
import { TtsClient } from "../tts-client.js";
import { meterAfterRequest } from "../token-economics.js";

const config = loadConfigFromEnv();
const registry = new ServiceRegistry(config);
const tts = new TtsClient(config.ttsBaseUrl);

const ROUTES: { prefix: string; serviceId: ServiceId; operation: string }[] = [
  { prefix: "/v1/sec-agent", serviceId: "sec-agent", operation: "infer" },
  { prefix: "/v1/search", serviceId: "search-gateway", operation: "search" },
  { prefix: "/v1/vault", serviceId: "vault-api", operation: "vault_read" },
  { prefix: "/v1/mail", serviceId: "li-mail", operation: "mail_summarize" },
];

function poolFromRequest(req: IncomingMessage): string | null {
  const h = req.headers["x-pool-id"];
  if (typeof h === "string" && h) return h;
  return null;
}

function idempotencyKey(req: IncomingMessage): string {
  const h = req.headers["x-idempotency-key"];
  if (typeof h === "string" && h) return h;
  return randomUUID();
}

async function handleGateway(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (url.pathname === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  const route = ROUTES.find(
    (r) => url.pathname === r.prefix || url.pathname.startsWith(`${r.prefix}/`)
  );
  if (!route) {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
    return;
  }

  const poolId = poolFromRequest(req);
  if (!poolId) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "x-pool-id required" }));
    return;
  }

  const auth = await tts.authorize(poolId, {
    product_id: route.serviceId,
    operation: route.operation,
    estimated_tokens: 10,
  });
  if (!auth.authorized) {
    res.writeHead(402, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "insufficient_tokens", reason: auth.reason }));
    return;
  }

  const started = Date.now();
  const subPath = url.pathname.slice(route.prefix.length) || "/";
  const upstream = await proxyToService(registry, route.serviceId, subPath, {
    method: req.method,
    headers: req.headers as HeadersInit,
  });
  const body = await upstream.text();
  res.writeHead(upstream.status, {
    "Content-Type": upstream.headers.get("content-type") ?? "application/json",
  });
  res.end(body);

  await meterAfterRequest(tts, {
    poolId,
    productId: route.serviceId,
    operation: route.operation,
    tokens: 10,
    idempotencyKey: idempotencyKey(req),
    requestId: auth.request_id,
    latencyMs: Date.now() - started,
    metadata: { path: url.pathname },
  });
}

const port = Number(process.env.LI_API_GATEWAY_PORT ?? 8080);
const server = createServer((req, res) => {
  void handleGateway(req, res);
});
server.listen(port, () => {
  console.log(`[li-api-kit gateway] :${port} → TTS ${config.ttsBaseUrl}`);
});
