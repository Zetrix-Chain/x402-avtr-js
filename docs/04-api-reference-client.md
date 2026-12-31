# API Reference — x402-avtr-client

Drop-in fetch replacement that transparently handles x402 payment challenges. The library signs and submits AvatarChain transactions when a protected API returns `402 Payment Required`.

## `createX402Fetch(config)`

Returns a `fetch`-compatible function with automatic payment handling.

```typescript
import { createX402Fetch } from 'x402-avtr-client'

const myFetch = createX402Fetch({
  wallet: {
    privateKey: process.env.X402_PRIVATE_KEY!,
    address:    process.env.X402_ADDRESS!,
    network:    'avatar:testnet',
  },
  node: {
    host: 'https://test-node.avatarlabs.si',
    port: '',
  },
})

const res = await myFetch('https://api.example.com/paid')
```

### `X402FetchConfig`

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `wallet` | `WalletConfigData` | Yes | — | Wallet credentials used to sign payments |
| `node` | `AvatarNodeConfig` | Yes | — | AvatarChain RPC node connection |
| `policy` | `PaymentPolicy` | No | — | Optional spend limits |
| `validBeforeOffset` | `number` | No | `300` | Seconds from now before a signed transaction expires (gasModel:client only) |

### `WalletConfigData`

| Field | Type | Description |
|---|---|---|
| `privateKey` | `string` | ED25519 private key for signing transactions |
| `address` | `string` | AvatarChain wallet address (AVTR…) |
| `network` | `string` | `"avatar:mainnet"` or `"avatar:testnet"` — no `-1` suffix. The deprecated aliases `"zetrix:mainnet"` / `"zetrix:testnet"` are still accepted. |

### `AvatarNodeConfig`

`ZetrixNodeConfig` is still exported as a deprecated alias of this type.

| Field | Type | Description |
|---|---|---|
| `host` | `string` | RPC node hostname. Defaults: `https://node.avatarlabs.si` (mainnet), `https://test-node.avatarlabs.si` (testnet) |
| `port` | `string` | RPC node port. Leave empty when connecting via DNS-mapped default hosts; use `18002` (mainnet) or `19333` (testnet) when connecting directly to a node IP |

### Network labels and helpers

```typescript
import {
  AVATAR_NETWORKS,            // ['avatar:mainnet', 'avatar:testnet']
  DEFAULT_NETWORK,            // 'avatar:testnet'
  DEPRECATED_NETWORK_ALIASES, // { 'zetrix:mainnet': 'avatar:mainnet', 'zetrix:testnet': 'avatar:testnet' }
  NATIVE_ASSET,               // 'AVTR'
  AVATAR_CHAIN_IDS,           // { 'avatar:testnet': 1900000100, 'avatar:mainnet': 185576623 }
  DEFAULT_NODE_URLS,          // https://test-node.avatarlabs.si, https://node.avatarlabs.si
  canonicalNetwork,           // 'zetrix:testnet' → 'avatar:testnet'; unknown → undefined
  isSupportedNetwork,
  selectPaymentOption,
} from 'x402-avtr-client'
```

`createX402Fetch` throws at creation if `wallet.network` is not `avatar:*` or a `zetrix:*`
alias — an unknown label such as `avatar:testnet-1` or `Avatar:testnet` never falls back to
another network. On a 402, `x402Fetch` uses `selectPaymentOption(accepts, wallet.network)`: it takes the first
`accepts[]` entry on the wallet's Avatar network, counting a `zetrix:*` label as its Avatar
network, and passes that entry to `PaymentEngine.pay` unchanged. The `X-PAYMENT` header
therefore carries the exact label the server advertised. The `zetrix:*` aliases exist only for
the transition and will be removed once every facilitator and resource server uses `avatar:*`.

### `PaymentPolicy`

| Field | Type | Description |
|---|---|---|
| `maxAmountPerRequest` | `string` | Maximum payment allowed per request in smallest unit. If the server demands more, `PaymentPolicyError` is thrown before signing. |

---

## `InsufficientBalanceError`

Thrown by `createX402Fetch` (and `PaymentEngine.pay`) when the wallet cannot cover the payment before signing. Extends `Error`.

```typescript
import { createX402Fetch, InsufficientBalanceError } from 'x402-avtr-client'

const myFetch = createX402Fetch({ wallet, node })

try {
  await myFetch('https://api.example.com/paid')
} catch (err) {
  if (err instanceof InsufficientBalanceError) {
    console.error(`Need ${err.required} ${err.asset}, have ${err.available}`)
  }
}
```

| Property | Type | Description |
|---|---|---|
| `required` | `string` | Amount needed (smallest unit). For AVTR, this is `amount + feeLimit`. |
| `available` | `string` | Balance currently held by the wallet |
| `asset` | `string` | `"AVTR"` or the ATP20 contract address |
| `message` | `string` | Human-readable description |

**When is it thrown?**

- `gasModel:client` + AVTR: if AVTR balance < payment amount + estimated gas fee.
- `gasModel:client` + ATP20: if token balance < payment amount (checked *before* fee estimation), or if AVTR balance < gas fee.
- `gasModel:facilitator` + ATP20: if token balance < payment amount (facilitator sponsors gas, so no AVTR check).

---

## `PaymentPolicyError`

Thrown by `createX402Fetch` when the server's `maxAmountRequired` exceeds `policy.maxAmountPerRequest`.

```typescript
import { PaymentPolicyError } from 'x402-avtr-client'

try {
  await myFetch(url)
} catch (err) {
  if (err instanceof PaymentPolicyError) {
    console.error('Payment refused by policy:', err.message)
  }
}
```

---

## `PaymentEngine`

Core orchestrator. Called internally by `createX402Fetch`. Exposed for advanced use.

```typescript
import { PaymentEngine } from 'x402-avtr-client'

const xPayment = await PaymentEngine.pay(payRequest, walletConfig, nodeConfig)
```

### `PaymentEngine.pay(req, wallet, node, opts?)`

| Parameter | Type | Description |
|---|---|---|
| `req` | `PayRequest` | Payment requirements from the 402 `accepts[]` array |
| `wallet` | `WalletConfigData` | Wallet credentials |
| `node` | `AvatarNodeConfig` | AvatarChain RPC node |
| `opts.validBeforeOffset` | `number` | Seconds offset for `validBefore` (default: 300) |

Returns a base64-encoded `X-Payment` header string. Throws `InsufficientBalanceError` if the wallet cannot cover the payment.

**ATP20 + gasModel:client — balance check sequence:**
For ATP20 client-gas payments, `pay()` performs two balance checks:
1. **Pre-fee**: token balance is checked before `estimateFee`. This prevents an opaque `errorCode 151` from contract simulation when the wallet holds zero tokens.
2. **Post-fee**: AVTR gas balance is checked using the estimated `feeLimit`. The token check is skipped here (it already passed in step 1), so only one `sdk.contract.call` is made.

### `PaymentEngine.fetchAccountInfo(address, node)`

Fetch the AVTR balance for a AvatarChain address. Returns `{ balance: '0' }` when the account does not exist or any RPC error occurs.

```typescript
const { balance } = await PaymentEngine.fetchAccountInfo(wallet.address, node)
console.log(`AVTR balance: ${balance}`)  // smallest unit
```

### `PaymentEngine.fetchATP20Balance(contractAddress, address, node)`

`PaymentEngine.fetchZTP20Balance` is kept as a deprecated alias.

Fetch the ATP20 token balance for an address by calling the contract's `balanceOf` method (ATP20 standard). Network errors from the RPC call propagate to the caller. Returns `{ balance: '0' }` for non-zero `errorCode`, missing response fields, or malformed JSON.

```typescript
const { balance } = await PaymentEngine.fetchATP20Balance(
  'AVTR3...contractAddress',
  wallet.address,
  node,
)
console.log(`Token balance: ${balance}`)   // smallest unit
```

### `PaymentEngine.checkBalance(req, wallet, node, feeLimit)`

Check that the wallet has sufficient balance to cover a payment. Throws `InsufficientBalanceError` if balance is too low.

| Parameter | Type | Description |
|---|---|---|
| `req` | `PayRequest` | Payment requirements (used for `asset`, `maxAmountRequired`) |
| `wallet` | `WalletConfigData` | Wallet to check |
| `node` | `AvatarNodeConfig` | AvatarChain RPC node |
| `feeLimit` | `string` | Gas fee limit in smallest unit. Pass `'0'` to skip the AVTR gas check (e.g. gasModel:facilitator). |

**Behaviour by asset:**
- `AVTR`: checks `AVTR balance >= maxAmountRequired + feeLimit`
- ATP20: checks `token balance >= maxAmountRequired`; then if `feeLimit > 0`, checks `AVTR balance >= feeLimit`

---

## `WalletSigner`

Low-level ED25519 signing. Used internally by `PaymentEngine`. All methods are static.

```typescript
import { WalletSigner } from 'x402-avtr-client'

const { signBlob, publicKey } = WalletSigner.sign(blob, wallet.privateKey)
```

| Parameter | Type | Description |
|---|---|---|
| `blob` | `string` | Hex-encoded AvatarChain transaction blob from `BlobBuilder.build` |
| `privateKey` | `string` | AvatarChain-encoded ED25519 private key (e.g. `"privBt…"`) |

Returns `{ signBlob, publicKey }` — both hex-encoded strings matching the AvatarChain baas-v2 `SignerEntity` schema.

---

## `BlobBuilder`

Builds a AvatarChain transaction blob for gasModel:client payments. The nonce is provided by the caller (use `PaymentEngine.fetchNonce()` to retrieve it). All methods are static.

```typescript
import { BlobBuilder } from 'x402-avtr-client'

const { blob } = BlobBuilder.build({
  asset:         'AVTR',           // 'AVTR' or a ATP20 contract address
  payTo,
  amount:        amountStr,
  clientAddress: wallet.address,
  nonce,                          // from PaymentEngine.fetchNonce()
  gasPrice:      '1000',
  feeLimit:      '1000000',
})
```

---

## `BlobDecoder`

Verifies and decodes a Facilitator-prepared blob (gasModel:facilitator).

```typescript
import { BlobDecoder, BlobVerificationError } from 'x402-avtr-client'
```

### `BlobVerificationError`

Thrown when blob verification fails (hash mismatch, signature invalid, expired).

---

## `FacilitatorPrepareClient`

HTTP client for `POST /prepare`. Called internally for gasModel:facilitator flows.

```typescript
import { FacilitatorPrepareClient } from 'x402-avtr-client'

const result = await FacilitatorPrepareClient.prepare(payRequest, walletAddress, prepareEndpoint)
```

---

## Types

### `PayRequest`

Payment requirements from the `accepts[]` array in a 402 response:

| Field | Type | Description |
|---|---|---|
| `scheme` | `string` | Payment scheme identifier |
| `network` | `string` | Target network |
| `maxAmountRequired` | `string` | Maximum amount in smallest unit |
| `asset` | `string` | Asset code or contract address |
| `payTo` | `string` | Recipient address |
| `gasModel` | `string` | `"client"` or `"facilitator"` |
| `gasPrice` | `string` | Gas price in smallest unit |
| `feeLimit` | `string` | Fee limit in smallest unit |
| `prepareEndpoint` | `string \| undefined` | Public proxy URL for `/prepare` (facilitator gas model only) |
| `x402Version` | `number` | Protocol version |

### `XPaymentPayload` (union)

- **`SignedTransactionPayload`** — gasModel:client. Contains `transactionBlob`, `signatures`, `validBefore`.
- **`FacilitatorPreparedPayload`** — gasModel:facilitator. Contains `blobId`, `blob`, `hash`, `clientSignature`, `validBefore`.
