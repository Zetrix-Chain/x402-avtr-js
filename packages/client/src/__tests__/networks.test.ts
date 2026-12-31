/**
 * Avatar network labels, deprecated zetrix:* aliases, native asset and default URLs.
 */

import { describe, it, expect } from 'vitest'
import {
  AVATAR_NETWORKS,
  AVATAR_CHAIN_IDS,
  DEFAULT_NETWORK,
  DEFAULT_NODE_URLS,
  DEPRECATED_NETWORK_ALIASES,
  NATIVE_ASSET,
  canonicalNetwork,
  isSupportedNetwork,
  requireNetwork,
  selectPaymentOption,
} from '../index'

describe('constants', () => {
  it('uses avatar:testnet / avatar:mainnet as the x402 labels, default testnet', () => {
    expect(AVATAR_NETWORKS).toEqual(['avatar:mainnet', 'avatar:testnet'])
    expect(DEFAULT_NETWORK).toBe('avatar:testnet')
  })

  it('native asset is AVTR', () => {
    expect(NATIVE_ASSET).toBe('AVTR')
  })

  it('network ids are 1900000100 (testnet) and 185576623 (mainnet)', () => {
    expect(AVATAR_CHAIN_IDS).toEqual({ 'avatar:testnet': 1900000100, 'avatar:mainnet': 185576623 })
  })

  it('default nodes are the avatarlabs.si hosts', () => {
    expect(DEFAULT_NODE_URLS).toEqual({
      'avatar:testnet': 'https://test-node.avatarlabs.si',
      'avatar:mainnet': 'https://node.avatarlabs.si',
    })
  })

  it('maps the deprecated zetrix:* labels to the Avatar networks', () => {
    expect(DEPRECATED_NETWORK_ALIASES).toEqual({
      'zetrix:mainnet': 'avatar:mainnet',
      'zetrix:testnet': 'avatar:testnet',
    })
  })
})

describe('canonicalNetwork / isSupportedNetwork', () => {
  it.each([
    ['avatar:testnet', 'avatar:testnet'],
    ['avatar:mainnet', 'avatar:mainnet'],
    ['zetrix:testnet', 'avatar:testnet'],
    ['zetrix:mainnet', 'avatar:mainnet'],
    [' avatar:testnet ', 'avatar:testnet'],
  ])('%s → %s', (label, expected) => {
    expect(canonicalNetwork(label)).toBe(expected)
    expect(isSupportedNetwork(label)).toBe(true)
  })

  it.each([
    'zetrix:testnet-1', 'avatar:testnet-1', 'Avatar:testnet', 'testnet', 'avatar:devnet',
    'eip155:8453', '', 'constructor', '__proto__', 'toString', 'hasOwnProperty',
  ])('rejects %j', (label) => {
    expect(canonicalNetwork(label)).toBeUndefined()
    expect(isSupportedNetwork(label)).toBe(false)
  })

  it('rejects a non-string label', () => {
    expect(canonicalNetwork(undefined as unknown as string)).toBeUndefined()
  })
})

describe('requireNetwork', () => {
  it('returns the Avatar network for a supported label', () => {
    expect(requireNetwork('zetrix:mainnet')).toBe('avatar:mainnet')
    expect(requireNetwork('avatar:testnet')).toBe('avatar:testnet')
  })

  it.each(['zetrix:testnet-1', 'Avatar:testnet', 'testnet', '', undefined])('throws for %j', (label) => {
    expect(() => requireNetwork(label, 'ctx')).toThrow(/^ctx: network ".*" is not supported/)
  })
})

describe('selectPaymentOption', () => {
  const testnet = { network: 'avatar:testnet', id: 't' }
  const legacy  = { network: 'zetrix:testnet', id: 'z' }
  const mainnet = { network: 'avatar:mainnet', id: 'm' }
  const evm     = { network: 'eip155:8453',    id: 'e' }

  it('returns the option unchanged, keeping a deprecated label', () => {
    expect(selectPaymentOption([legacy], 'avatar:testnet')).toBe(legacy)
  })

  it('matches the wallet network across alias and Avatar label', () => {
    expect(selectPaymentOption([mainnet, testnet], 'zetrix:testnet')).toBe(testnet)
  })

  it('skips options on other networks and takes the one on the wallet network', () => {
    expect(selectPaymentOption([evm, mainnet, testnet], 'avatar:testnet')).toBe(testnet)
  })

  // An unknown or missing wallet label must never fall back to the first option
  // (which could be mainnet).
  it.each(['zetrix:testnet-1', 'avatar:testnet-1', 'Avatar:testnet', 'testnet', '', undefined])(
    'throws for wallet network %j instead of picking an option',
    (label) => {
      expect(() => selectPaymentOption([mainnet, testnet], label as unknown as string))
        .toThrow('wallet: network')
    },
  )

  it('throws when nothing is on a supported network', () => {
    expect(() => selectPaymentOption([evm], 'avatar:testnet'))
      .toThrow('no payment option on a supported network (offered: eip155:8453')
  })

  it('throws when nothing is on the wallet network', () => {
    expect(() => selectPaymentOption([mainnet], 'avatar:testnet'))
      .toThrow('no payment option for wallet network "avatar:testnet" (offered: avatar:mainnet)')
  })

  it('ignores malformed entries', () => {
    expect(selectPaymentOption([null as unknown as typeof testnet, testnet], 'avatar:testnet')).toBe(testnet)
  })
})
