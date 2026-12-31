/**
 * The client runs on avatarlabs-sdk-nodejs.
 *
 *   - A blob built by BlobBuilder (avatarlabs-sdk-nodejs) decodes with BlobDecoder,
 *     which loads the protobuf bundle shipped in avatarlabs-sdk-nodejs.
 *   - Node config accepts https: a full URL or `secure: true` reaches the SDK.
 */

import { describe, it, expect } from 'vitest'
import { BlobBuilder } from '../blob-builder'
import { BlobDecoder } from '../blob-decoder'
import { PaymentEngine, toSdkOptions } from '../payment-engine'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const avtrBundle = require('avatarlabs-sdk-nodejs/lib/crypto/protobuf/bundle.json')

const PAYER  = 'AVTR3ZDobwRfK794px8FwiK8MseCNzqqwdmrTX'
const PAY_TO = 'AVTR3ZDobwRfK794px8FwiK8MseCNzqqwdmrTX'
const BASE   = { clientAddress: PAYER, nonce: '7', gasPrice: '1000', feeLimit: '100000' }

describe('avatarlabs-sdk-nodejs blob round trip', () => {
  it('uses the AvatarLabs protobuf bundle (avtrChainVersion, not ZTXChainVersion)', () => {
    const text = JSON.stringify(avtrBundle)
    expect(text).toContain('avtrChainVersion')
    expect(text).not.toContain('ZTXChainVersion')
  })

  it('decodes a native payCoin blob built with avatarlabs-sdk-nodejs', () => {
    const { blob } = BlobBuilder.build({ ...BASE, asset: 'AVTR', payTo: PAY_TO, amount: '1234567' })
    expect(BlobDecoder.decode(blob)).toEqual({ payTo: PAY_TO, amount: '1234567' })
    expect(() => BlobDecoder.verify(blob, PAY_TO, '1234567')).not.toThrow()
  })

  it('decodes a token transfer blob built with avatarlabs-sdk-nodejs', () => {
    const { blob } = BlobBuilder.build({ ...BASE, asset: 'AVTRtokenContract', payTo: PAY_TO, amount: '500' })
    expect(BlobDecoder.decode(blob)).toEqual({ payTo: PAY_TO, amount: '500' })
  })

  it('refuses a ZTX payer address (avatarlabs-sdk-nodejs only accepts AVTR addresses)', () => {
    expect(() => BlobBuilder.build({
      ...BASE, clientAddress: 'ZTX3dVZwEjzHFJCNwNwMWg68rY4oCAwqssgX6', asset: 'AVTR', payTo: PAY_TO, amount: '1',
    })).toThrow(/Invalid sourceAddress/)
  })
})

describe('toSdkOptions', () => {
  it('takes https from a full URL', () => {
    expect(toSdkOptions({ host: 'https://test-node.avatarlabs.si' }))
      .toEqual({ host: 'test-node.avatarlabs.si', secure: true })
  })

  it('takes http from an http URL and keeps its port and path', () => {
    expect(toSdkOptions({ host: 'http://10.0.0.5:19333/rpc/' }))
      .toEqual({ host: '10.0.0.5:19333/rpc', secure: false })
  })

  it('uses `secure` for a bare host', () => {
    expect(toSdkOptions({ host: 'test-node.avatarlabs.si', secure: true }))
      .toEqual({ host: 'test-node.avatarlabs.si', secure: true })
  })

  it('defaults to http for a bare host', () => {
    expect(toSdkOptions({ host: 'node.example', port: '' }))
      .toEqual({ host: 'node.example', secure: false })
  })

  it('appends the port to the host, since the SDK has no port option', () => {
    expect(toSdkOptions({ host: '10.0.0.5', port: '19333' }))
      .toEqual({ host: '10.0.0.5:19333', secure: false })
    expect(toSdkOptions({ host: '10.0.0.5:19333', port: '19333' }))
      .toEqual({ host: '10.0.0.5:19333', secure: false })
    expect(toSdkOptions({ host: 'https://test-node.avatarlabs.si', port: '8443' }))
      .toEqual({ host: 'test-node.avatarlabs.si:8443', secure: true })
  })

  it('lets the URL scheme win over `secure`', () => {
    expect(toSdkOptions({ host: 'http://node.example', secure: true }).secure).toBe(false)
  })
})

describe('PaymentEngine._createSdk passes the https node config to the SDK', () => {
  it('full https URL', () => {
    const sdk = PaymentEngine._createSdk({ host: 'https://test-node.avatarlabs.si', port: '' })
    expect(sdk.options.host).toBe('test-node.avatarlabs.si')
    expect(sdk.options.secure).toBe(true)
  })

  it('bare host with secure: true', () => {
    const sdk = PaymentEngine._createSdk({ host: 'test-node.avatarlabs.si', secure: true })
    expect(sdk.options.host).toBe('test-node.avatarlabs.si')
    expect(sdk.options.secure).toBe(true)
  })
})
