# li-api-kit

Reusable Li API surface (WP-040): **TTS metering middleware**, service registry, and unified gateway sketch for **klaut.pro**.

## Exports

- `withTokenEconomics(handler)` — authorize via TTS, run handler, record usage
- `proxyToService(serviceId, path)` — forward to configured backend (stub when `*_STUB=1`)
- Gateway: `npm start` — routes below

## klaut.pro gateway routes

| Prefix | Backend (`ServiceId`) | TTS product |
|--------|----------------------|-------------|
| `/v1/books/*` | `li-books-gateway` | `li-books` |
| `/v1/secrets/*` | `li-secrets-api` | `vault-api` |
| `/v1/search/*` | `search-gateway` | `search-gateway` |
| `/v1/mail/*` | `li-mail` | `li-mail` |
| `/v1/vault/*` | `vault-api` | `vault-api` |
| `/v1/sec-agent/*` | `sec-agent` | `sec-agent` |
| `GET /v1/klaut/routes` | discovery JSON (no TTS) | — |

li-httpd terminates TLS and forwards `/v1/*` to this gateway. **klaut-mcp** and **klaut-portal** call these prefixes via `KLAUT_GATEWAY_URL`.

## Headers

| Header | Purpose |
|--------|---------|
| `X-Pool-Id` | Tenant token pool UUID |
| `X-Idempotency-Key` | Dedupe usage debits |
| `Authorization` | Bearer JWT or `klaut_sk_…` API key |

## Env

| Variable | Default |
|----------|---------|
| `TTS_BASE_URL` | `http://127.0.0.1:8090` |
| `LI_BOOKS_GATEWAY_URL` | `http://127.0.0.1:8092` |
| `LI_SECRETS_API_URL` / `VAULT_API_URL` | `http://127.0.0.1:8083` |
| `SEC_AGENT_URL` / `SEARCH_GATEWAY_URL` | local stubs |
| `LI_MAIL` | always stub until WP-111 |

## Tests

```bash
npm test
```

Requires sibling `token-telemetry-service` for e2e import path.
