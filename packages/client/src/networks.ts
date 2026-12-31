/**
 * AvatarChain network labels, native asset and default endpoints.
 *
 * x402 network labels are `avatar:testnet` and `avatar:mainnet`.
 *
 * Transition: `zetrix:testnet` / `zetrix:mainnet` are accepted as deprecated
 * aliases of the Avatar networks, because some facilitators and resource
 * servers still advertise the old label. The client always sends back the
 * label the 402 response carried, so a payment works before and after a
 * producer switches to `avatar:*`. The aliases will be removed once every
 * producer uses `avatar:*`.
 */

/** Canonical AvatarChain x402 network labels. */
export const AVATAR_NETWORKS = ['avatar:mainnet', 'avatar:testnet'] as const
export type AvatarNetwork = typeof AVATAR_NETWORKS[number]

/** Network used when none is configured. */
export const DEFAULT_NETWORK: AvatarNetwork = 'avatar:testnet'

/**
 * Old labels still accepted during the transition, mapped to the Avatar network they mean.
 * @deprecated Will be removed once all facilitators and resource servers use `avatar:*`.
 */
export const DEPRECATED_NETWORK_ALIASES: Readonly<Record<string, AvatarNetwork>> = {
  'zetrix:mainnet': 'avatar:mainnet',
  'zetrix:testnet': 'avatar:testnet',
}

/** Native gas coin of AvatarChain. Use this as the 402 `asset` for native payments. */
export const NATIVE_ASSET = 'AVTR'

/** AvatarChain network ids. */
export const AVATAR_CHAIN_IDS: Readonly<Record<AvatarNetwork, number>> = {
  'avatar:testnet': 1900000100,
  'avatar:mainnet': 185576623,
}

/** Default RPC node per network. The mainnet node is the planned host. */
export const DEFAULT_NODE_URLS: Readonly<Record<AvatarNetwork, string>> = {
  'avatar:testnet': 'https://test-node.avatarlabs.si',
  'avatar:mainnet': 'https://node.avatarlabs.si',
}

/**
 * Map a network label to its canonical Avatar network.
 * Accepts `avatar:*` and the deprecated `zetrix:*` aliases; returns undefined for anything else.
 */
export function canonicalNetwork(label: string): AvatarNetwork | undefined {
  if (typeof label !== 'string') return undefined
  const value = label.trim()
  if ((AVATAR_NETWORKS as readonly string[]).includes(value)) return value as AvatarNetwork
  // Own keys only, so names such as "constructor" or "__proto__" never match.
  return Object.prototype.hasOwnProperty.call(DEPRECATED_NETWORK_ALIASES, value)
    ? DEPRECATED_NETWORK_ALIASES[value]
    : undefined
}

/** True for `avatar:testnet`, `avatar:mainnet` and their deprecated `zetrix:*` aliases. */
export function isSupportedNetwork(label: string): boolean {
  return canonicalNetwork(label) !== undefined
}

/**
 * Map a network label to its Avatar network, or throw if the label is not
 * `avatar:*` or a deprecated `zetrix:*` alias. Never guesses: an unknown label must
 * not fall through to some default network.
 *
 * @param context — prefix for the error message, e.g. "x402Fetch"
 */
export function requireNetwork(label: string | undefined, context = 'network'): AvatarNetwork {
  const network = canonicalNetwork(label ?? '')
  if (!network) {
    throw new Error(
      `${context}: network "${label ?? ''}" is not supported; use ${AVATAR_NETWORKS.join(' or ')} ` +
      `(deprecated aliases: ${Object.keys(DEPRECATED_NETWORK_ALIASES).join(', ')})`
    )
  }
  return network
}

/**
 * Pick the payment option to pay from a 402 `accepts[]` list.
 *
 * The wallet's network must be a supported label (`avatar:*` or a deprecated `zetrix:*`
 * alias). Only options on that same Avatar network are considered; `zetrix:testnet` and
 * `avatar:testnet` count as the same network. The option is returned unchanged, so the
 * caller sends back the exact label the server advertised.
 *
 * @throws if the wallet network is missing or unknown, or no option matches it
 */
export function selectPaymentOption<T extends { network: string }>(
  accepts: readonly T[],
  walletNetwork: string,
): T {
  const wanted = requireNetwork(walletNetwork, 'wallet')
  const supported = accepts.filter(
    (a) => typeof a?.network === 'string' && isSupportedNetwork(a.network),
  )
  if (supported.length === 0) {
    const offered = accepts.map((a) => a?.network).join(', ')
    throw new Error(
      `no payment option on a supported network (offered: ${offered}; ` +
      `supported: ${AVATAR_NETWORKS.join(', ')})`
    )
  }

  const match = supported.find((a) => canonicalNetwork(a.network) === wanted)
  if (!match) {
    const offered = supported.map((a) => a.network).join(', ')
    throw new Error(
      `no payment option for wallet network "${walletNetwork}" (offered: ${offered})`
    )
  }
  return match
}
