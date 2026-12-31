/**
 * Defaults for the MCP server's environment config.
 */

import { describe, it, expect } from 'vitest'
import { resolveAtp20Decimals, resolveNetwork, resolveNodeHost } from '../defaults'

describe('resolveNetwork', () => {
  it('defaults to avatar:testnet when X402_NETWORK is not set', () => {
    expect(resolveNetwork(undefined)).toBe('avatar:testnet')
  })

  it('defaults to avatar:testnet when X402_NETWORK is blank', () => {
    expect(resolveNetwork('  ')).toBe('avatar:testnet')
  })

  it.each(['zetrix:testnet-1', 'avatar:testnet-1', 'Avatar:testnet', 'testnet'])(
    'throws for an unknown X402_NETWORK %j',
    (label) => {
      expect(() => resolveNetwork(label)).toThrow('X402_NETWORK: network')
    },
  )

  it('keeps the configured label as given, including a deprecated alias', () => {
    expect(resolveNetwork('avatar:mainnet')).toBe('avatar:mainnet')
    expect(resolveNetwork(' zetrix:testnet ')).toBe('zetrix:testnet')
  })
})

describe('resolveNodeHost', () => {
  it('uses the Avatar testnet node for avatar:testnet', () => {
    expect(resolveNodeHost('avatar:testnet')).toBe('https://test-node.avatarlabs.si')
  })

  it('uses the Avatar testnet node for the deprecated zetrix:testnet alias', () => {
    expect(resolveNodeHost('zetrix:testnet')).toBe('https://test-node.avatarlabs.si')
  })

  it('uses the Avatar mainnet node for avatar:mainnet', () => {
    expect(resolveNodeHost('avatar:mainnet')).toBe('https://node.avatarlabs.si')
  })

  it.each(['zetrix:testnet-1', 'testnet', ''])('throws for unknown network %j', (label) => {
    expect(() => resolveNodeHost(label)).toThrow('is not supported')
  })
})

describe('resolveAtp20Decimals', () => {
  it('reads X402_ATP20_DECIMALS', () => {
    expect(resolveAtp20Decimals({ X402_ATP20_DECIMALS: '8' })).toBe(8)
  })

  it('falls back to the deprecated X402_ZTP20_DECIMALS', () => {
    expect(resolveAtp20Decimals({ X402_ZTP20_DECIMALS: '2' })).toBe(2)
  })

  it('prefers X402_ATP20_DECIMALS over the deprecated name', () => {
    expect(resolveAtp20Decimals({ X402_ATP20_DECIMALS: '8', X402_ZTP20_DECIMALS: '2' })).toBe(8)
  })

  it('returns undefined when unset or not a number', () => {
    expect(resolveAtp20Decimals({})).toBeUndefined()
    expect(resolveAtp20Decimals({ X402_ATP20_DECIMALS: 'abc' })).toBeUndefined()
  })
})
