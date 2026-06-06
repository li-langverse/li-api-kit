import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import type { ApiKitConfig, ServiceId } from "../config.js";
import { ServiceRegistry, proxyToService } from "../registry.js";
import { TtsClient } from "../tts-client.js";
import { meterAfterRequest } from "../token-economics.js";

function ttsProductId(serviceId: ServiceId): string {
  if (serviceId === "li-books-gateway") return "li-books";
  if (serviceId === "li-secrets-api") return "vault-api";
  return serviceId;
}

const ROUTES: { prefix: string; serviceId: ServiceId; operation: string | ((path: string) => string) }[] = [
  { prefix: "/v1/sec-agent", serviceId: "sec-agent", operation: "infer" },
  { prefix: "/v1/search", serviceId: "search-gateway", operation: "search" },
  { prefix: "/v1/vault", serviceId: "vault-api", operation: "vault_read" },
  { prefix: "/v1/secrets", serviceId: "li-secrets-api", operation: "secrets_crud" },
  { prefix: "/v1/mail", serviceId: "li-mail", operation: "mail_summarize" },
  { prefix: "/v1/books", serviceId: "li-books-gateway", operation: booksOperation },
];

/** Public route catalog for klaut.pro portal + klaut-mcp (no TTS). */
export const KLAUT_ROUTE_CATALOG = ROUTES.map((r) => ({
  prefix: r.prefix,
  service: r.serviceId,
  product_id: ttsProductId(r.serviceId),
}));

function booksOperation(pathname: string): string {
  if (pathname.includes("/law/search")) return "law_rag_query";
  if (pathname.includes("/parse") || pathname.includes("/receipts")) return "receipt_parse";
  return "chat_turn";
}

function resolveOperation(route: (typeof ROUTES)[number], pathname: string): string {
  return typeof route.operation === "function" ? route.operation(pathname) : route.operation;
}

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

export function createGatewayHandler(config: ApiKitConfig, tts: TtsClient) {
  const registry = new ServiceRegistry(config);

  return async function handleGateway(
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (url.pathname === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (url.pathname === "/v1/klaut/routes" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          platform: "klaut.pro",
          routes: KLAUT_ROUTE_CATALOG,
          discovery: "/v1/klaut/routes",
        })
      );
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

    const operation = resolveOperation(route, url.pathname);
    const productId = ttsProductId(route.serviceId);
    const auth = await tts.authorize(poolId, {
      product_id: productId,
      operation,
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

    await meterAfterRequest(tts, {
      poolId,
      productId,
      operation,
      tokens: 10,
      idempotencyKey: idempotencyKey(req),
      requestId: auth.request_id,
      latencyMs: Date.now() - started,
      metadata: { path: url.pathname },
    });

    res.writeHead(upstream.status, {
      "Content-Type": upstream.headers.get("content-type") ?? "application/json",
    });
    res.end(body);
  };
}

