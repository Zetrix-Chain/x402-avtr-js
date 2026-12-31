/**
 * Unit tests for the testnet-only guard. No network access: the node is a stub.
 */

import { describe, it, expect } from 'vitest'
import { checkTestnetChain } from './chain-guard'

function stubNode(body: unknown, status = 200): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status })) as typeof fetch
}

describe('checkTestnetChain', () => {
  it('passes for avatar:testnet on a node reporting the testnet id', async () => {
    const r = await checkTestnetChain('avatar:testnet', 'https://node', stubNode({ network_id: 1900000100 }))
    expect(r.ok).toBe(true)
  })

  it('passes for the deprecated zetrix:testnet alias on the testnet node', async () => {
    const r = await checkTestnetChain('zetrix:testnet', 'https://node', stubNode({ network_id: 1900000100 }))
    expect(r.ok).toBe(true)
  })

  it('blocks avatar:testnet when the node reports the mainnet id', async () => {
    const r = await checkTestnetChain('avatar:testnet', 'https://node', stubNode({ network_id: 185576623 }))
    expect(r.ok).toBe(false)
    expect(r.reason).toContain('185576623')
  })

  it('blocks a mainnet label without asking the node', async () => {
    const r = await checkTestnetChain('avatar:mainnet', 'https://node', (() => { throw new Error('called') }) as unknown as typeof fetch)
    expect(r.ok).toBe(false)
  })

  it('blocks an unknown label', async () => {
    const r = await checkTestnetChain('zetrix:testnet-1', 'https://node', stubNode({ network_id: 1900000100 }))
    expect(r.ok).toBe(false)
  })

  it('blocks when /hello has no network_id', async () => {
    const r = await checkTestnetChain('avatar:testnet', 'https://node', stubNode({}))
    expect(r.ok).toBe(false)
  })

  it('blocks when /hello fails', async () => {
    const r = await checkTestnetChain('avatar:testnet', 'https://node', stubNode({}, 503))
    expect(r.ok).toBe(false)
    const r2 = await checkTestnetChain('avatar:testnet', 'https://node', (async () => { throw new Error('down') }) as typeof fetch)
    expect(r2.ok).toBe(false)
    expect(r2.reason).toContain('down')
  })
})
