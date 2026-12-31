/**
 * [TEST] BlobBuilder — PAY_COIN (type 7) and INVOKE_CONTRACT unit tests
 *
 * Tests for BlobBuilder.build() — constructs AvatarChain transaction blobs for
 * gasModel:client payments (combinations ① AVTR+client and ② ATP20+client).
 *
 * BlobBuilder uses avatarlabs-sdk-nodejs transaction.buildBlob() which is a local
 * protobuf computation — no network calls, fully deterministic.
 *
 * RED phase: tests fail until BlobBuilder is implemented.
 */

import { describe, it, expect } from 'vitest'
import { BlobBuilder, BlobBuildParams } from '../blob-builder'
import type { OperationSpec } from '../blob-builder'

// ---------------------------------------------------------------------------
// Test fixtures — distinct ephemeral AvatarChain addresses (APP-M02)
// Using three separate keypairs so CLIENT_ADDRESS, PAY_TO, and ATP20_CONTRACT
// are all different — ensures tests catch accidental address conflation bugs.
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { keypair: avtrKeypair } = require('avatarlabs-encryption-nodejs')

const CLIENT_ADDRESS: string = (avtrKeypair.getKeyPair('ed25519') as { address: string }).address
const PAY_TO: string         = (avtrKeypair.getKeyPair('ed25519') as { address: string }).address
const ATP20_CONTRACT: string = (avtrKeypair.getKeyPair('ed25519') as { address: string }).address

const BASE_PARAMS: Omit<BlobBuildParams, 'asset'> = {
  payTo:         PAY_TO,
  amount:        '1000000',
  clientAddress: CLIENT_ADDRESS,
  nonce:         '42',
  gasPrice:      '1000',
  feeLimit:      '2000000',
}

// Pre-built blobs for determinism tests (computed from real SDK — same input = same output)
const AVTR_PARAMS:    BlobBuildParams = { ...BASE_PARAMS, asset: 'AVTR' }
const ATP20_PARAMS:  BlobBuildParams = { ...BASE_PARAMS, asset: ATP20_CONTRACT }

// ---------------------------------------------------------------------------
// 1. Return value shape
// ---------------------------------------------------------------------------

describe('BlobBuilder.build — return value', () => {
  it('returns an object with a blob property for AVTR asset (PAY_COIN)', () => {
    const result = BlobBuilder.build(AVTR_PARAMS)
    expect(result).toHaveProperty('blob')
  })

  it('blob is a non-empty lowercase hex string for AVTR', () => {
    const { blob } = BlobBuilder.build(AVTR_PARAMS)
    expect(typeof blob).toBe('string')
    expect(blob.length).toBeGreaterThan(0)
    expect(blob).toMatch(/^[0-9a-f]+$/)
  })

  it('returns an object with a blob property for ATP20 asset (INVOKE_CONTRACT)', () => {
    const result = BlobBuilder.build(ATP20_PARAMS)
    expect(result).toHaveProperty('blob')
  })

  it('blob is a non-empty lowercase hex string for ATP20', () => {
    const { blob } = BlobBuilder.build(ATP20_PARAMS)
    expect(typeof blob).toBe('string')
    expect(blob.length).toBeGreaterThan(0)
    expect(blob).toMatch(/^[0-9a-f]+$/)
  })
})

// ---------------------------------------------------------------------------
// 2. PAY_COIN path (asset === 'AVTR') vs INVOKE_CONTRACT path (ATP20 contract)
// ---------------------------------------------------------------------------

describe('BlobBuilder.build — PAY_COIN vs INVOKE_CONTRACT', () => {
  it('AVTR and ATP20 blobs are different (different operation type encoded)', () => {
    const { blob: avtrBlob }   = BlobBuilder.build(AVTR_PARAMS)
    const { blob: atp20Blob } = BlobBuilder.build(ATP20_PARAMS)
    expect(avtrBlob).not.toBe(atp20Blob)
  })

  it('ATP20 blob is longer than AVTR blob (INVOKE_CONTRACT encodes input JSON)', () => {
    const { blob: avtrBlob }   = BlobBuilder.build(AVTR_PARAMS)
    const { blob: atp20Blob } = BlobBuilder.build(ATP20_PARAMS)
    expect(atp20Blob.length).toBeGreaterThan(avtrBlob.length)
  })
})

// ---------------------------------------------------------------------------
// 3. Determinism — same params always produce the same blob
// ---------------------------------------------------------------------------

describe('BlobBuilder.build — determinism', () => {
  it('AVTR: same params always produce the same blob', () => {
    const { blob: b1 } = BlobBuilder.build(AVTR_PARAMS)
    const { blob: b2 } = BlobBuilder.build(AVTR_PARAMS)
    expect(b1).toBe(b2)
  })

  it('ATP20: same params always produce the same blob', () => {
    const { blob: b1 } = BlobBuilder.build(ATP20_PARAMS)
    const { blob: b2 } = BlobBuilder.build(ATP20_PARAMS)
    expect(b1).toBe(b2)
  })
})

// ---------------------------------------------------------------------------
// 4. Parameter sensitivity — changing any param changes the blob
// ---------------------------------------------------------------------------

describe('BlobBuilder.build — parameter sensitivity', () => {
  it('different amount produces a different AVTR blob', () => {
    const { blob: b1 } = BlobBuilder.build({ ...AVTR_PARAMS, amount: '1000000' })
    const { blob: b2 } = BlobBuilder.build({ ...AVTR_PARAMS, amount: '2000000' })
    expect(b1).not.toBe(b2)
  })

  it('different nonce produces a different AVTR blob', () => {
    const { blob: b1 } = BlobBuilder.build({ ...AVTR_PARAMS, nonce: '42' })
    const { blob: b2 } = BlobBuilder.build({ ...AVTR_PARAMS, nonce: '43' })
    expect(b1).not.toBe(b2)
  })

  it('different gasPrice produces a different AVTR blob', () => {
    const { blob: b1 } = BlobBuilder.build({ ...AVTR_PARAMS, gasPrice: '1000' })
    const { blob: b2 } = BlobBuilder.build({ ...AVTR_PARAMS, gasPrice: '2000' })
    expect(b1).not.toBe(b2)
  })

  it('different feeLimit produces a different AVTR blob', () => {
    const { blob: b1 } = BlobBuilder.build({ ...AVTR_PARAMS, feeLimit: '2000000' })
    const { blob: b2 } = BlobBuilder.build({ ...AVTR_PARAMS, feeLimit: '4000000' })
    expect(b1).not.toBe(b2)
  })

  it('different amount produces a different ATP20 blob (encoded in input JSON)', () => {
    const { blob: b1 } = BlobBuilder.build({ ...ATP20_PARAMS, amount: '1000000' })
    const { blob: b2 } = BlobBuilder.build({ ...ATP20_PARAMS, amount: '5000000' })
    expect(b1).not.toBe(b2)
  })
})

// ---------------------------------------------------------------------------
// 5. ATP20 INVOKE_CONTRACT — input JSON format
// ---------------------------------------------------------------------------

describe('BlobBuilder.build — ATP20 INVOKE_CONTRACT input encoding', () => {
  it('ATP20 blob encodes the transfer method in input (hex-decode check)', () => {
    const { blob } = BlobBuilder.build(ATP20_PARAMS)
    // The blob is hex-encoded protobuf. The input JSON is embedded as a UTF-8 string.
    // Decoding should reveal the method name and params.
    const decoded = Buffer.from(blob, 'hex').toString('latin1')
    expect(decoded).toContain('transfer')
    expect(decoded).toContain(PAY_TO)
  })

  it('ATP20 blob encodes the amount in the input JSON', () => {
    const { blob } = BlobBuilder.build({ ...ATP20_PARAMS, amount: '9876543' })
    const decoded = Buffer.from(blob, 'hex').toString('latin1')
    expect(decoded).toContain('9876543')
  })
})

// ---------------------------------------------------------------------------
// 6. Error handling
// ---------------------------------------------------------------------------

describe('BlobBuilder.build — error handling', () => {
  it('throws when clientAddress is invalid (not a AvatarChain address)', () => {
    expect(() =>
      BlobBuilder.build({ ...AVTR_PARAMS, clientAddress: 'not-an-address' })
    ).toThrow()
  })

  it('throws when amount is non-numeric', () => {
    expect(() =>
      BlobBuilder.build({ ...AVTR_PARAMS, amount: 'invalid' })
    ).toThrow()
  })

  it('throws when amount is zero for AVTR (APP-M01)', () => {
    expect(() =>
      BlobBuilder.build({ ...AVTR_PARAMS, amount: '0' })
    ).toThrow('AVTR amount must be greater than 0')
  })

  it('allows zero amount for ATP20 (token amount; gasAmount is a separate field)', () => {
    expect(() =>
      BlobBuilder.build({ ...ATP20_PARAMS, amount: '0' })
    ).not.toThrow()
  })

  it('throws when nonce is non-numeric', () => {
    expect(() =>
      BlobBuilder.build({ ...AVTR_PARAMS, nonce: 'abc' })
    ).toThrow()
  })
})

// ---------------------------------------------------------------------------
// 7. BlobBuilder.buildOperation — extracted operation builder
// ---------------------------------------------------------------------------

describe('BlobBuilder.buildOperation', () => {
  it('returns payCoin operation for AVTR asset', () => {
    const op: OperationSpec = BlobBuilder.buildOperation('AVTR', PAY_TO, '1000000', CLIENT_ADDRESS)
    expect(op.type).toBe('payCoin')
    expect((op.data as Record<string, unknown>).destAddress).toBe(PAY_TO)
    expect((op.data as Record<string, unknown>).gasAmount).toBe('1000000')
  })

  it('returns contractInvokeByGas operation for ATP20 asset', () => {
    const op: OperationSpec = BlobBuilder.buildOperation(ATP20_CONTRACT, PAY_TO, '5000', CLIENT_ADDRESS)
    expect(op.type).toBe('contractInvokeByGas')
    expect((op.data as Record<string, unknown>).contractAddress).toBe(ATP20_CONTRACT)
    // sourceAddress must be absent — outer tx sourceAddress covers the operation
    expect((op.data as Record<string, unknown>).sourceAddress).toBeUndefined()
    // gasAmount must be absent — string '0' is truthy so the protobuf encoder sets
    // amount:0 in the wire format; the AvatarChain HTTP proxy rejects that with error 93.
    // Omitting the field entirely matches sdk.operation.contractInvokeByGasOperation behaviour.
    expect((op.data as Record<string, unknown>).gasAmount).toBeUndefined()
  })

  it('ATP20 input JSON has method "transfer" with to and value params', () => {
    const op: OperationSpec = BlobBuilder.buildOperation(ATP20_CONTRACT, PAY_TO, '9999', CLIENT_ADDRESS)
    const input = JSON.parse((op.data as Record<string, unknown>).input as string)
    expect(input.method).toBe('transfer')
    expect(input.params.to).toBe(PAY_TO)
    expect(input.params.value).toBe('9999')
  })

  it('AVTR and ATP20 operations have different types', () => {
    const avtr   = BlobBuilder.buildOperation('AVTR', PAY_TO, '1000', CLIENT_ADDRESS)
    const atp20 = BlobBuilder.buildOperation(ATP20_CONTRACT, PAY_TO, '1000', CLIENT_ADDRESS)
    expect(avtr.type).not.toBe(atp20.type)
  })

  it('treats unrecognised asset string as ATP20 contract address (fallthrough)', () => {
    const op = BlobBuilder.buildOperation('NOT_AVTR', PAY_TO, '100', CLIENT_ADDRESS)
    expect(op.type).toBe('contractInvokeByGas')
    expect((op.data as Record<string, unknown>).contractAddress).toBe('NOT_AVTR')
  })
})
