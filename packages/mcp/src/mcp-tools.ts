/**
 * MCP tool handlers for x402 AvatarChain payments.
 * [IMPL] x402-avtr-mcp MCP server
 *
 * Tools:
 *   fetch_with_payment        — HTTP fetch with automatic x402 payment
 *   get_wallet_info           — return configured wallet address/network
 *   check_payment_capability  — query the AvatarChain RPC node for wallet balance
 */

import { PaymentEngine, NATIVE_ASSET, requireNetwork, selectPaymentOption } from 'x402-avtr-client'
import type { AvatarNodeConfig, PayRequest, PayOptions } from 'x402-avtr-client'
import type { WalletConfigData } from 'x402-avtr-client'
import type { PaymentPolicy } from 'x402-avtr-client'
import { HsmSigner } from './hsm-signer'

// avatarlabs-sdk-nodejs ships as CommonJS
// eslint-disable-next-line @typescript-eslint/no-require-imports
const _sdkCtor = require('avatarlabs-sdk-nodejs')

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface HsmSignerConfig {
  address:   string
  network:   string
  password?: string
  baseUrl:   string
}

export interface McpToolConfig {
  wallet:              WalletConfigData | null
  hsmConfig?:          HsmSignerConfig
  node:                AvatarNodeConfig
  policy?:             PaymentPolicy
  validBeforeOffset?:  number
  /**
   * Decimal places for ATP20 tokens when formatting human-readable amounts.
   * AVTR is always 6. ATP20 defaults to 6 (most tokens); override if your
   * token uses different precision (e.g. 8 for BTC-pegged tokens).
   */
  atp20Decimals?:      number
  /** @deprecated Use {@link McpToolConfig.atp20Decimals}. */
  ztp20Decimals?:      number
}

export interface FetchInput {
  url:          string
  method?:      string
  headers?:     Record<string, string>
  body?:        string
  hsmPassword?: string
}

export interface FetchResult {
  status:           number
  body:             string
  paymentMade:      boolean
  /** Raw amount in smallest unit (e.g. "100000" for 0.1 AVTR, or token smallest unit) */
  amountPaid:       string
  /** Human-readable amount with correct decimals (e.g. "0.1 AVTR" or "0.01 tokens") */
  amountPaidHuman:  string
  asset:            string
}

export interface WalletInfo {
  address:    string
  network:    string
  configured: boolean
  signerMode: 'local' | 'hsm' | 'unconfigured'
}

export interface CapabilityResult {
  capable: boolean
  balance: string
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Address checks are local (base58 + checksum); the SDK never contacts this host for them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const _Ctor: new (opts: { host: string }) => any = _sdkCtor.default ?? _sdkCtor
const _sdk = new _Ctor({ host: 'localhost' })

/**
 * True when `value` is a valid AvatarChain address: 38 characters starting with "AVTR",
 * with a correct checksum (checked by the AvatarLabs SDK).
 */
export async function isAvatarAddress(value: string): Promise<boolean> {
  if (!/^AVTR[1-9A-HJ-NP-Za-km-z]{34}$/.test(value)) return false
  const result = await _sdk.account.checkValid(value) as { result?: { isValid?: boolean } } | undefined
  return result?.result?.isValid === true
}


function parseSafeAmount(value: string, label: string): bigint {
  if (!/^\d+$/.test(value)) {
    throw new Error(`fetch_with_payment: ${label} "${value}" is not a valid integer amount string`)
  }
  return BigInt(value)
}

/**
 * Format a raw smallest-unit amount into a human-readable string.
 * AVTR: 1 AVTR = 1,000,000 smallest units  (6 decimals)
 * ATP20: caller-supplied decimals (default 6)
 */
function formatAmount(amount: string, asset: string, atp20Decimals: number): string {
  if (!/^\d+$/.test(amount)) return `${amount} (raw)`
  const raw      = BigInt(amount)
  const isNative = asset === NATIVE_ASSET
  const decimals = isNative ? 6 : atp20Decimals
  const unit     = isNative ? NATIVE_ASSET : 'tokens'
  const divisor  = BigInt(10) ** BigInt(decimals)
  const whole    = raw / divisor
  const frac     = raw % divisor
  if (frac === 0n) return `${whole} ${unit}`
  const fracStr  = frac.toString().padStart(decimals, '0').replace(/0+$/, '')
  return `${whole}.${fracStr} ${unit}`
}

// ---------------------------------------------------------------------------
// createMcpTools
// ---------------------------------------------------------------------------

export function createMcpTools(config: McpToolConfig) {
  const { wallet, hsmConfig, node, policy, validBeforeOffset } = config
  const atp20Decimals = config.atp20Decimals ?? config.ztp20Decimals ?? 6
  // Fail fast: an unknown network must never fall through to another chain.
  if (wallet)    requireNetwork(wallet.network, 'createMcpTools: wallet')
  if (hsmConfig) requireNetwork(hsmConfig.network, 'createMcpTools: hsmConfig')
  const payOptions: PayOptions = { validBeforeOffset }

  return {
    async fetch_with_payment(input: FetchInput): Promise<FetchResult> {
      const { url, method, headers, body } = input
      const init: RequestInit = {}
      if (method)  init.method  = method
      if (headers) init.headers = headers
      if (body)    init.body    = body

      const response = await fetch(url, init)

      if (response.status !== 402) {
        return { status: response.status, body: await response.text(), paymentMade: false, amountPaid: '', amountPaidHuman: '', asset: '' }
      }

      // APP-M02: guard — at least one signer must be configured
      if (!wallet && !hsmConfig) {
        throw new Error(
          'fetch_with_payment: no signer configured — set X402_PRIVATE_KEY (local) or X402_ADDRESS without X402_PRIVATE_KEY (HSM)'
        )
      }

      let parsed: { x402Version: number; error: string; accepts: PayRequest[] }
      try {
        parsed = await response.json() as typeof parsed
      } catch {
        throw new Error('fetch_with_payment: 402 response did not return valid JSON')
      }

      if (!parsed.accepts?.length) {
        throw new Error('fetch_with_payment: 402 response has no payment options in accepts[]')
      }

      let req: PayRequest
      try {
        req = selectPaymentOption(parsed.accepts, (wallet?.network ?? hsmConfig?.network)!)
      } catch (e) {
        throw new Error(`fetch_with_payment: ${(e as Error).message}`)
      }

      // APP-M01: enforce PaymentPolicy before signing
      if (policy?.maxAmountPerRequest !== undefined) {
        const limit  = parseSafeAmount(policy.maxAmountPerRequest, 'policy.maxAmountPerRequest')
        const amount = parseSafeAmount(req.maxAmountRequired,      'maxAmountRequired')
        if (amount > limit) {
          throw new Error(
            `fetch_with_payment: payment amount ${req.maxAmountRequired} exceeds policy limit ${policy.maxAmountPerRequest}`
          )
        }
      }

      let signerFn: ((blob: string) => Promise<{ signBlob: string; publicKey: string }>) | undefined

      if (hsmConfig) {
        const password = input.hsmPassword ?? hsmConfig.password
        if (!password) {
          throw new Error(
            'fetch_with_payment: HSM mode requires a password — set X402_HSM_PASSWORD or pass hsmPassword in the tool call'
          )
        }
        signerFn = (blob) => HsmSigner.sign(blob, hsmConfig.address, password, hsmConfig.baseUrl)
      }

      const effectiveWallet = wallet ?? { privateKey: '', address: hsmConfig!.address, network: hsmConfig!.network }
      const xPayment = signerFn
        ? await PaymentEngine.pay(req, effectiveWallet, node, payOptions, signerFn)
        : await PaymentEngine.pay(req, effectiveWallet, node, payOptions)

      const retryInit: RequestInit = {
        ...init,
        headers: { ...(headers ?? {}), 'x-payment': xPayment },
      }

      const retryResponse = await fetch(url, retryInit)
      return {
        status:          retryResponse.status,
        body:            await retryResponse.text(),
        paymentMade:     true,
        amountPaid:      req.maxAmountRequired,
        amountPaidHuman: formatAmount(req.maxAmountRequired, req.asset, atp20Decimals),
        asset:           req.asset,
      }
    },

    get_wallet_info(): WalletInfo {
      if (wallet)    return { address: wallet.address, network: wallet.network, configured: true, signerMode: 'local' }
      if (hsmConfig) return { address: hsmConfig.address, network: hsmConfig.network, configured: true, signerMode: 'hsm' }
      return { address: '', network: '', configured: false, signerMode: 'unconfigured' }
    },

    async check_payment_capability(input: { asset?: string } = {}): Promise<CapabilityResult> {
      const effectiveAddress = wallet?.address ?? hsmConfig?.address
      if (!effectiveAddress) {
        return { capable: false, balance: '0' }
      }

      const asset = input.asset ?? NATIVE_ASSET
      if (asset !== NATIVE_ASSET && !(await isAvatarAddress(asset))) {
        throw new Error(
          `check_payment_capability: invalid asset "${asset}" — must be "${NATIVE_ASSET}" or a valid AvatarChain contract address`
        )
      }

      const { balance } = asset === NATIVE_ASSET
        ? await PaymentEngine.fetchAccountInfo(effectiveAddress, node)
        : await PaymentEngine.fetchATP20Balance(asset, effectiveAddress, node)
      return { capable: BigInt(balance) > 0n, balance }
    },
  }
}
