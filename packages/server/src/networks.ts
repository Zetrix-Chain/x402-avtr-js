/**
 * AvatarChain network labels, native asset and default facilitator.
 *
 * x402 network labels are `avatar:testnet` and `avatar:mainnet`.
 * `zetrix:testnet` / `zetrix:mainnet` are accepted as deprecated aliases during the
 * transition: a facilitator that still lists `zetrix:testnet` in GET /supported needs
 * the resource server to advertise that label. Set `network` to whatever your facilitator
 * supports. The aliases will be removed once every facilitator uses `avatar:*`.
 */

export const AVATAR_NETWORKS = ['avatar:mainnet', 'avatar:testnet'] as const
export type AvatarNetwork = typeof AVATAR_NETWORKS[number]

/**
 * @deprecated Will be removed once all facilitators and resource servers use `avatar:*`.
 */
export const DEPRECATED_NETWORK_ALIASES: Readonly<Record<string, AvatarNetwork>> = {
  'zetrix:mainnet': 'avatar:mainnet',
  'zetrix:testnet': 'avatar:testnet',
}

/** Native gas coin of AvatarChain. */
export const NATIVE_ASSET = 'AVTR'

/** Default facilitator per network. No mainnet facilitator is published yet. */
export const DEFAULT_FACILITATOR_URLS: Readonly<Partial<Record<AvatarNetwork, string>>> = {
  'avatar:testnet': 'https://api-sandbox.avatarlabs.si/avtr/facilitator',
}

/** Map a label (`avatar:*` or a deprecated `zetrix:*` alias) to its Avatar network. */
export function canonicalNetwork(label: string): AvatarNetwork | undefined {
  if (typeof label !== 'string') return undefined
  const value = label.trim()
  if ((AVATAR_NETWORKS as readonly string[]).includes(value)) return value as AvatarNetwork
  // Own keys only, so names such as "constructor" or "__proto__" never match.
  return Object.prototype.hasOwnProperty.call(DEPRECATED_NETWORK_ALIASES, value)
    ? DEPRECATED_NETWORK_ALIASES[value]
    : undefined
}
