# li-api-kit

Reusable Li API surface (WP-040): **TTS metering middleware**, service registry, and unified gateway sketch.

## Exports

- `withTokenEconomics(handler)` — authorize via TTS, run handler, record usage
- `proxyToService(serviceId, path)` — forward to configured backend (stub when `*_STUB=1`)
- Gateway: `npm start` — routes `/v1/sec-agent/*`, `/v1/search/*`, `/v1/vault/*`, `/v1/mail/*`

## Headers

| Header | Purpose |
|--------|---------|
| `X-Pool-Id` | Tenant token pool UUID |
| `X-Idempotency-Key` | Dedupe usage debits |

## Env

| Variable | Default |
|----------|---------|
| `TTS_BASE_URL` | `http://127.0.0.1:8090` |
| `SEC_AGENT_URL` / `SEARCH_GATEWAY_URL` / `VAULT_API_URL` | local stubs |
| `LI_MAIL` | always stub until WP-111 |

## Tests

```bash
npm test
```

Requires sibling `token-telemetry-service` for e2e import path.
