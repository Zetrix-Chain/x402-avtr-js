/**
 * Testnet-only guard for the integration suites.
 *
 * The configured label is not enough: a label of avatar:testnet pointed at a mainnet
 * node would still sign and settle on mainnet. So the guard also asks the node for its
 * network id (GET /hello → network_id) and requires the Avatar testnet id.
 */

import { AVATAR_CHAIN_IDS, canonicalNetwork } from 'x402-avtr-client'

export interface ChainGuardResult {
  ok:     boolean
  reason: string
}

/**
 * @param network     — the x402 label the suites will use (X402_NETWORK)
 * @param nodeBaseUrl — RPC node base URL, e.g. https://test-node.avatarlabs.si
 */
export async function checkTestnetChain(
  network: string,
  nodeBaseUrl: string,
  fetchFn: typeof fetch = fetch,
): Promise<ChainGuardResult> {
  if (canonicalNetwork(network) !== 'avatar:testnet') {
    return { ok: false, reason: `network label "${network}" is not avatar:testnet` }
  }
  const expected = AVATAR_CHAIN_IDS['avatar:testnet']
  let networkId: unknown
  try {
    const res = await fetchFn(`${nodeBaseUrl.replace(/\/+$/, '')}/hello`, { signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return { ok: false, reason: `node /hello returned HTTP ${res.status}` }
    networkId = ((await res.json()) as { network_id?: unknown }).network_id
  } catch (e) {
    return { ok: false, reason: `node /hello failed: ${(e as Error).message}` }
  }
  if (Number(networkId) !== expected) {
    return { ok: false, reason: `node network_id ${String(networkId)} is not the Avatar testnet id ${expected}` }
  }
  return { ok: true, reason: `node network_id ${expected} (Avatar testnet)` }
}
