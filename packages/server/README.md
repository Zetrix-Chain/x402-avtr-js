# x402-avtr-server

Express middleware for protecting routes with x402 payment requirements on the AvatarChain network. Returns `402 Payment Required` with a machine-readable `accepts[]` body; verifies and settles payments through a Facilitator.

## Install

```bash
npm install x402-avtr-server
# or
pnpm add x402-avtr-server
```

Express is a peer dependency — install it separately if not already present:

```bash
npm install express
```

## Quick start

```typescript
import express from 'express'
import { paymentMiddleware } from 'x402-avtr-server'

const app = express()

app.get(
  '/api/data',
  paymentMiddleware({
    amount:                 '10000',           // 0.01 AVTR
    asset:                  'AVTR',
    payTo:                  process.env.X402_ADDRESS!,
    network:                'avatar:testnet',
    facilitatorUrl:         process.env.X402_FACILITATOR_URL!,
    facilitatorApiKey:      process.env.X402_FACILITATOR_API_KEY,
    facilitatorBearerToken: process.env.X402_FACILITATOR_BEARER_TOKEN,
    gasModel:               'client',
  }),
  (_req, res) => {
    res.json({ data: 'protected resource' })
  },
)

app.listen(3000)
```

A plain `GET /api/data` without payment returns:

```json
{
  "x402Version": 2,
  "error": "X-Payment header required",
  "accepts": [
    {
      "scheme": "exact",
      "network": "avatar:testnet",
      "maxAmountRequired": "10000",
      "asset": "AVTR",
      "payTo": "AVTR...",
      "gasModel": "client"
    }
  ]
}
```

## Configuration

| Field | Required | Description |
|---|---|---|
| `amount` | Yes | Payment amount in smallest unit (e.g. `"10000"` = 0.01 AVTR) |
| `asset` | Yes | `"AVTR"` or ATP20 contract address |
| `payTo` | Yes | Recipient AvatarChain address |
| `network` | Yes | `"avatar:mainnet"` or `"avatar:testnet"`. Deprecated `"zetrix:*"` aliases are still accepted: advertise the label your facilitator lists in `GET /supported` |
| `facilitatorUrl` | Mainnet | Private Facilitator base URL (server-side only). Testnet default: `https://api-sandbox.avatarlabs.si/avtr/facilitator` |
| `facilitatorApiKey` | No | `x-api-key` header for Facilitator |
| `facilitatorBearerToken` | No | `Authorization: Bearer` token for Facilitator |
| `gasModel` | No | `"client"` (AVTR native) or `"facilitator"` (ATP20 sponsored). Default: `"facilitator"` |
| `logger` | No | Pass `console` to enable logging |

## Environment variables

| Variable | Description |
|---|---|
| `X402_ADDRESS` | Recipient AvatarChain wallet address (`payTo` value) |
| `X402_FACILITATOR_URL` | Private Facilitator base URL (server-side only, never exposed to clients) |
| `X402_FACILITATOR_API_KEY` | `x-api-key` header for Facilitator (optional) |
| `X402_FACILITATOR_BEARER_TOKEN` | `Authorization: Bearer` token for Facilitator (optional) |

## How it works

```
Client                    Resource Server           Facilitator
  │                              │                       │
  │──── GET /api/data ──────────>│                       │
  │                              │                       │
  │<─── 402 + accepts[] ─────────│                       │
  │                              │                       │
  │  (client signs AVTR tx)       │                       │
  │                              │                       │
  │──── GET /api/data ──────────>│                       │
  │     X-Payment: <blob>        │                       │
  │                              │ PayloadVerifier checks │
  │                              │ payTo/amount/asset     │
  │                              │ locally —              │
  │                              │ mismatch → 402 here,   │
  │                              │ Facilitator never called│
  │                              │──── POST /verify ────>│
  │                              │<─── isValid:true ─────│
  │                              │                       │
  │<─── 200 + data ──────────────│                       │
  │                              │──── POST /settle ────>│ (async)
```

The local `PayloadVerifier` check is a defense-in-depth gate: it decodes the submitted
blob and compares its `payTo`/`amount`/asset against the middleware's own config, before
the external Facilitator's `/verify` is ever called — so a compromised or buggy
Facilitator can never override a locally-detected mismatch.

## Ecosystem

| Package | Purpose |
|---|---|
| [`x402-avtr-client`](https://www.npmjs.com/package/x402-avtr-client) | Client-side: auto-pay 402 responses with a AvatarChain wallet |
| [`x402-avtr-mcp`](https://www.npmjs.com/package/x402-avtr-mcp) | MCP server: give AI agents (Claude, etc.) automatic payment capabilities |

## Node.js requirement

Node.js ≥ 18.

## License

MIT — [MyEG Services Berhad](https://www.myeg.com.my)
