# Configuration

All configuration options for the three packages in x402-avtr-js.

## Environment variables

### Client (`x402-avtr-client`)

The client package does not read environment variables directly. Credentials are passed programmatically via `createX402Fetch`:

```typescript
const myFetch = createX402Fetch({
  wallet: {
    privateKey: process.env.X402_PRIVATE_KEY!,
    address:    process.env.X402_ADDRESS!,
    network:    process.env.X402_NETWORK ?? 'avatar:testnet',
  },
  node: {
    host: process.env.X402_NODE_HOST ?? 'https://test-node.avatarlabs.si',
    port: process.env.X402_NODE_PORT ?? '',
    secure: process.env.X402_NODE_SECURE === 'true',  // or pass a full https:// URL as host
  },
  policy: {
    maxAmountPerRequest: process.env.X402_MAX_AMOUNT_PER_REQUEST,
  },
})
```

### MCP server (`x402-avtr-mcp`)

The MCP server reads these environment variables at startup:

| Variable | Required | Default | Description |
|---|---|---|---|
| `X402_PRIVATE_KEY` | Local mode only | — | ED25519 private key. Set to activate local signing. Omit to use HSM mode. |
| `X402_ADDRESS` | Yes | — | AvatarChain address (AVTR…). In HSM mode this is the HSM account address. |
| `X402_NETWORK` | No | `avatar:testnet` | `avatar:mainnet` or `avatar:testnet` (the deprecated `zetrix:*` aliases are still accepted, see [Network values](#network-values)) |
| `X402_HSM_PASSWORD` | No | — | Pre-configured HSM account password (HSM mode). If not set, caller must pass `hsmPassword` per `fetch_with_payment` call. |
| `X402_HSM_BASE_URL` | No | auto-derived from `X402_NETWORK` | AvatarChain HSM API base URL override. Defaults: `https://public-api-sandbox.avatarlabs.si` (testnet), `https://public-api.avatarlabs.si` (mainnet). |
| `X402_NODE_HOST` | No | auto-derived from `X402_NETWORK` | RPC node hostname or full URL (e.g. `https://test-node.avatarlabs.si`). Defaults: `https://node.avatarlabs.si` (mainnet), `https://test-node.avatarlabs.si` (testnet) |
| `X402_NODE_PORT` | No | _(empty)_ | RPC node port. Leave empty for default DNS-mapped hosts. Use `18002` (mainnet) or `19333` (testnet) when connecting directly to a node IP. |
| `X402_NODE_SECURE` | No | `false` | `true` to use https when `X402_NODE_HOST` is a bare hostname. Not needed when `X402_NODE_HOST` is a full URL such as `https://test-node.avatarlabs.si`; the scheme decides. |
| `X402_MAX_AMOUNT_PER_REQUEST` | No | _(no limit)_ | Maximum payment per request in smallest unit |
| `X402_ATP20_DECIMALS` | No | `6` | Decimal places for ATP20 token amounts in human-readable output. AVTR is always 6 decimals. The old name `X402_ZTP20_DECIMALS` is still read if this is not set. |

#### Signer modes

The MCP server selects a signer mode based on which env vars are present:

| Mode | Condition | Description |
|---|---|---|
| **Local** | `X402_PRIVATE_KEY` + `X402_ADDRESS` + `X402_NETWORK` | Signs transactions locally using the ED25519 private key. Simple to set up; suitable for development and automated agents where the private key is already secured. |
| **HSM** | `X402_ADDRESS` + `X402_NETWORK`, no `X402_PRIVATE_KEY` | Delegates signing to the AvatarLabs HSM API (`POST /api/hsm/sign-blob`). The private key never leaves the HSM service. Suitable for production deployments where key exposure is a concern. |
| **Unconfigured** | Neither set | `fetch_with_payment` throws when a 402 is received; `check_payment_capability` returns `capable: false`. |

In HSM mode the password can be supplied in two ways:
- **Pre-configured** (`X402_HSM_PASSWORD` set at startup) — fully autonomous; no per-call input needed
- **Runtime** (`X402_HSM_PASSWORD` not set) — the LLM must pass `hsmPassword` in each `fetch_with_payment` call

> ⚠️ **Runtime mode security note:** In runtime mode, `hsmPassword` is passed as a plain argument in every `fetch_with_payment` call over the MCP stdio channel. MCP host tooling (debug logs, audit trails, MCP inspector) may record tool arguments including this password. Use `X402_HSM_PASSWORD` (pre-configured) for unattended or production deployments. Runtime mode is intended for interactive or short-lived sessions only.

### Resource server (using `x402-avtr-server`)

The server package does not read environment variables directly. Pass them programmatically:

| Variable (conventional) | Required | Description |
|---|---|---|
| `X402_ADDRESS` | Yes | Recipient address — value of `payTo` |
| `X402_NETWORK` | Yes | Network for `paymentMiddleware` config — the label your facilitator lists in `GET /supported` |
| `X402_FACILITATOR_URL` | Mainnet | **Private** Facilitator base URL (server-side only). Testnet default: `https://api-sandbox.avatarlabs.si/avtr/facilitator` |
| `X402_FACILITATOR_API_KEY` | No | `x-api-key` for Facilitator calls |
| `X402_FACILITATOR_BEARER_TOKEN` | No | `Authorization: Bearer` token for Facilitator calls |
| `X402_PREPARE_ENDPOINT` | No | **Public** proxy URL for `/prepare` — advertised to clients |

---

## Network values

Valid network identifiers:

| Network | Value |
|---|---|
| AvatarChain Mainnet | `avatar:mainnet` (network id 185576623) |
| AvatarChain Testnet | `avatar:testnet` (network id 1900000100) — the default |

Any other label — including the old `-1` suffix format (`avatar:mainnet-1`, `zetrix:testnet-1`),
a different case (`Avatar:testnet`) or a bare `testnet` — is **rejected**: `WalletConfig.load`,
`createX402Fetch`, `paymentMiddleware` and the MCP server (at startup) all throw instead of
guessing a network.

**Deprecated aliases (transition only).** `zetrix:testnet` and `zetrix:mainnet` are still
accepted and mean `avatar:testnet` and `avatar:mainnet`. Some facilitators still list
`zetrix:testnet` in `GET /supported`, so:

- The client pays a 402 whose `accepts[].network` is either label, and always sends back the
  exact label the 402 carried. A wallet set to `avatar:testnet` pays a `zetrix:testnet` 402
  and the other way round.
- A resource server should advertise the label its facilitator lists in `GET /supported`.
  The middleware accepts both and treats them as the same network when checking a payment.

The aliases will be removed once every facilitator and resource server uses `avatar:*`.

---

## Amount units

All payment amounts are strings representing the smallest indivisible unit:

**AVTR (native coin — always 6 decimal places):**

| AVTR amount | String value |
|---|---|
| 0.000001 AVTR | `"1"` |
| 0.01 AVTR | `"10000"` |
| 1 AVTR | `"1000000"` |
| 100 AVTR | `"100000000"` |

**ATP20 tokens** — decimal places depend on the token contract. The MCP server uses `X402_ATP20_DECIMALS` (default `6`) to format human-readable amounts. For example, with 6 decimals: `"1000000"` → `"1 tokens"`.

Use string, not number, to avoid JavaScript floating-point precision loss on large values.

---

## `PaymentMiddlewareConfig` (server)

Full options for `paymentMiddleware()`:

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `amount` | `string` | Yes | — | Payment amount in smallest unit |
| `asset` | `string` | Yes | — | `"AVTR"` or ATP20 contract address |
| `payTo` | `string` | Yes | — | Recipient address |
| `network` | `string` | Yes | — | `avatar:mainnet` or `avatar:testnet` (or a deprecated `zetrix:*` alias — use the label your facilitator lists in `GET /supported`) |
| `facilitatorUrl` | `string` | Testnet: no; mainnet: yes | `https://api-sandbox.avatarlabs.si/avtr/facilitator` on testnet | Private Facilitator base URL |
| `facilitatorApiKey` | `string` | No | — | `x-api-key` header for Facilitator |
| `facilitatorBearerToken` | `string` | No | — | `Authorization: Bearer` token for Facilitator |
| `gasModel` | `"client" \| "facilitator"` | No | `"facilitator"` | Gas model. AVTR requires `"client"`. |
| `gasPrice` | `string` | No | — | Gas price in smallest unit |
| `feeLimit` | `string` | No | — | Fee limit in smallest unit |
| `prepareEndpoint` | `string` | No | — | Public proxy URL for `/prepare` (gasModel:facilitator only) |
| `logger` | `Logger` | No | silent | Pass `console` to enable output |

---

## `X402FetchConfig` (client)

Full options for `createX402Fetch()`:

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `wallet.privateKey` | `string` | Yes | — | ED25519 private key |
| `wallet.address` | `string` | Yes | — | Wallet address |
| `wallet.network` | `string` | Yes | — | Network identifier |
| `node.host` | `string` | Yes | — | RPC node hostname |
| `node.port` | `string` | Yes | — | RPC node port (empty string for DNS-mapped hosts) |
| `policy.maxAmountPerRequest` | `string` | No | — | Max payment per request |
| `validBeforeOffset` | `number` | No | `300` | Transaction expiry offset in seconds |

---

## Gas model selection

| Scenario | `gasModel` | Notes |
|---|---|---|
| Paying with AVTR (native coin) | `"client"` | Payer holds AVTR and pays their own gas — required for native AVTR |
| Paying with ATP20 token, gas sponsored | `"facilitator"` | Gas paid by Facilitator's wallet; client calls `/prepare` first |
