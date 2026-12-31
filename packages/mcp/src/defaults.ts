/**
 * Defaults for the MCP server's environment config.
 */

import { DEFAULT_NETWORK, DEFAULT_NODE_URLS, requireNetwork } from 'x402-avtr-client'

/**
 * X402_NETWORK, or avatar:testnet when it is not set. The label is kept as given.
 * @throws if X402_NETWORK is set to anything other than avatar:* or a deprecated zetrix:* alias
 */
export function resolveNetwork(value: string | undefined): string {
  const trimmed = (value ?? '').trim()
  if (!trimmed) return DEFAULT_NETWORK
  requireNetwork(trimmed, 'X402_NETWORK')
  return trimmed
}

/**
 * Default RPC node for a network label: https://test-node.avatarlabs.si for avatar:testnet
 * (and its deprecated alias zetrix:testnet), https://node.avatarlabs.si for avatar:mainnet.
 * @throws for an unknown label
 */
export function resolveNodeHost(network: string): string {
  return DEFAULT_NODE_URLS[requireNetwork(network, 'resolveNodeHost')]
}

/**
 * Decimal places for ATP20 amounts from X402_ATP20_DECIMALS, falling back to the
 * deprecated X402_ZTP20_DECIMALS. Returns undefined when neither is a whole number.
 */
export function resolveAtp20Decimals(env: Record<string, string | undefined>): number | undefined {
  const raw = env.X402_ATP20_DECIMALS ?? env.X402_ZTP20_DECIMALS
  const parsed = parseInt(raw ?? '', 10)
  return Number.isInteger(parsed) ? parsed : undefined
}
