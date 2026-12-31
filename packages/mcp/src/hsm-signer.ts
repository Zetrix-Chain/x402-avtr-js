/**
 * HsmSigner — signs AvatarChain transaction blobs via the AvatarLabs HSM API.
 * HSM keypair support for x402-avtr-mcp
 *
 * API endpoint: POST /api/hsm/sign-blob
 *   Testnet: https://public-api-sandbox.avatarlabs.si/api/hsm/sign-blob
 *   Mainnet: https://public-api.avatarlabs.si/api/hsm/sign-blob
 *            (planned host, not live yet — set X402_HSM_BASE_URL if yours differs)
 */

import { requireNetwork } from 'x402-avtr-client'

/** Default HSM API base URL per Avatar network. */
export const DEFAULT_HSM_BASE_URLS = {
  'avatar:testnet': 'https://public-api-sandbox.avatarlabs.si',
  'avatar:mainnet': 'https://public-api.avatarlabs.si',
} as const

export interface HsmSignerEntity {
  signBlob:  string
  publicKey: string
}

/**
 * HSM API base URL for a network label. avatar:testnet and its deprecated alias
 * zetrix:testnet use the sandbox; avatar:mainnet and zetrix:mainnet use mainnet.
 * @throws for an unknown label
 */
export function resolveHsmBaseUrl(network: string): string {
  return DEFAULT_HSM_BASE_URLS[requireNetwork(network, 'resolveHsmBaseUrl')]
}

export const HsmSigner = {
  async sign(
    blob:    string,
    address: string,
    password: string,
    baseUrl: string,
  ): Promise<HsmSignerEntity> {
    const response = await fetch(`${baseUrl}/api/hsm/sign-blob`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ blob, address, password }),
    })

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      throw new Error(`HsmSigner.sign: HTTP ${response.status} from HSM API — ${body}`)
    }

    const data = await response.json() as {
      success:   boolean
      object:    Array<{ signBlob: string; publicKey: string }>
      messages?: Array<{ type: string; errorCode: number; message: string }>
    }

    if (!data.success || !data.object?.length) {
      const errMsg = data.messages?.find(m => m.type === 'ERROR')?.message ?? 'unknown error'
      throw new Error(`HsmSigner.sign: HSM API returned failure — ${errMsg}`)
    }

    return { signBlob: data.object[0].signBlob, publicKey: data.object[0].publicKey }
  },
}
