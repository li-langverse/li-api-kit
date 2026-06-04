export interface AuthorizeResponse {
  authorized: boolean;
  request_id: string;
  ceiling_tokens: number;
  balance_after_reserve?: number;
  reason?: string;
}

export interface UsageResponse {
  debited: boolean;
  cost_tokens: number;
  balance_tokens: number;
  duplicate: boolean;
  usage_id: string;
}

export class TtsClient {
  constructor(private baseUrl: string) {}

  async authorize(
    poolId: string,
    body: { product_id: string; operation: string; estimated_tokens: number }
  ): Promise<AuthorizeResponse> {
    const res = await fetch(
      `${this.baseUrl}/v1/pools/${poolId}/authorize`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
    const json = (await res.json()) as {
      authorized: boolean;
      requestId?: string;
      request_id?: string;
      ceilingTokens?: number;
      ceiling_tokens?: number;
      balanceAfterReserve?: number;
      balance_after_reserve?: number;
      reason?: string;
    };
    return {
      authorized: json.authorized,
      request_id: json.request_id ?? json.requestId ?? "",
      ceiling_tokens: json.ceiling_tokens ?? json.ceilingTokens ?? 0,
      balance_after_reserve:
        json.balance_after_reserve ?? json.balanceAfterReserve,
      reason: json.reason,
    };
  }

  async recordUsage(body: {
    pool_id: string;
    product_id: string;
    operation: string;
    tokens?: number;
    idempotency_key: string;
    request_id?: string;
    metadata?: Record<string, unknown>;
    latency_ms?: number;
  }): Promise<UsageResponse> {
    const res = await fetch(`${this.baseUrl}/v1/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        `tts_usage_failed:${res.status}:${JSON.stringify(err)}`
      );
    }
    const json = (await res.json()) as {
      debited: boolean;
      cost_tokens: number;
      balance_tokens: number;
      duplicate: boolean;
      usage_id: string;
    };
    return json;
  }

  async getBalance(poolId: string): Promise<number> {
    const res = await fetch(`${this.baseUrl}/v1/pools/${poolId}/balance`);
    const json = (await res.json()) as { balance_tokens: number };
    return json.balance_tokens;
  }
}
