import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { TtsClient } from "./tts-client.js";

export interface TokenEconomicsContext {
  poolId: string;
  productId: string;
  operation: string;
  estimatedTokens: number;
  requestId: string;
}

export type LiHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  ctx: TokenEconomicsContext
) => void | Promise<void>;

export interface WithTokenEconomicsOptions {
  tts: TtsClient;
  productId: string;
  operation: string;
  estimatedTokens?: number;
  resolvePoolId: (req: IncomingMessage) => string | null;
}

function readIdempotencyKey(req: IncomingMessage): string {
  const h = req.headers["x-idempotency-key"];
  if (typeof h === "string" && h) return h;
  return randomUUID();
}

export function withTokenEconomics(
  opts: WithTokenEconomicsOptions,
  handler: LiHandler
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    const poolId = opts.resolvePoolId(req);
    if (!poolId) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "pool_id_required" }));
      return;
    }

    const estimated = opts.estimatedTokens ?? 10;
    const auth = await opts.tts.authorize(poolId, {
      product_id: opts.productId,
      operation: opts.operation,
      estimated_tokens: estimated,
    });

    if (!auth.authorized) {
      res.writeHead(402, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          error: "insufficient_tokens",
          reason: auth.reason,
          request_id: auth.request_id,
        })
      );
      return;
    }

    const started = Date.now();
    const ctx: TokenEconomicsContext = {
      poolId,
      productId: opts.productId,
      operation: opts.operation,
      estimatedTokens: estimated,
      requestId: auth.request_id,
    };

    try {
      await handler(req, res, ctx);
    } finally {
      if (!res.writableEnded) {
        return;
      }
      const latencyMs = Date.now() - started;
      try {
        await opts.tts.recordUsage({
          pool_id: poolId,
          product_id: opts.productId,
          operation: opts.operation,
          tokens: estimated,
          idempotency_key: readIdempotencyKey(req),
          request_id: ctx.requestId,
          latency_ms: latencyMs,
          metadata: { path: req.url ?? "/" },
        });
      } catch {
        /* metering best-effort after response */
      }
    }
  };
}

/** Record usage after handler completes (call from gateway when response is sent). */
export async function meterAfterRequest(
  tts: TtsClient,
  params: {
    poolId: string;
    productId: string;
    operation: string;
    tokens: number;
    idempotencyKey: string;
    requestId: string;
    latencyMs: number;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  await tts.recordUsage({
    pool_id: params.poolId,
    product_id: params.productId,
    operation: params.operation,
    tokens: params.tokens,
    idempotency_key: params.idempotencyKey,
    request_id: params.requestId,
    latency_ms: params.latencyMs,
    metadata: params.metadata,
  });
}
