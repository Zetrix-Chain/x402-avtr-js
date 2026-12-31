/**
 * FacilitatorSettleStatusClient — GET /settle/status?blobId= (C9 — NEW endpoint)
 *
 * Used ONLY after sponsored-mode /settle returns HTTP 202.
 *
 * Terminal answers — polling stops at once:
 *   - CONFIRMED → extract txHash
 *   - FAILED    → keep errorCode + errorMsg
 *   - EXPIRED   → the receipt is finished and must not be reused. This describes the
 *                 receipt, not the payer: a settlement can expire after the funds already
 *                 moved on chain, so EXPIRED never means "not charged". The result carries
 *                 needsReconciliation:true so the billing question is settled separately.
 *
 * Everything else is non-terminal and keeps polling: PENDING/QUEUED/SUBMITTED, any status
 * this client does not recognise, HTTP 5xx, an unparseable body, and network errors or
 * timeouts. After the attempt cap the result is UNKNOWN — never FAILED or EXPIRED, because
 * an unknown answer must not void a receipt that may have been paid.
 *
 * Do NOT use for self-pay settlements (HTTP 200 from /settle already has final txHash).
 */

import { SettleStatusResult, FacilitatorAuth } from '../types'

const POLL_INTERVAL_MS = 5000
const MAX_ATTEMPTS = 80  // 80 × 5s = 400s (~6 min) — testnet Paymaster can have high latency

type Envelope = { object?: Record<string, unknown>; success?: boolean }

export const FacilitatorSettleStatusClient = {
  /**
   * Poll GET /settle/status?blobId= until terminal status.
   * @param blobId — blob ID returned in the HTTP 202 settle response
   * @param facilitatorUrl — Facilitator base URL
   * @param auth — optional API key and bearer token for Facilitator access
   */
  async poll(blobId: string, facilitatorUrl: string, auth?: FacilitatorAuth): Promise<SettleStatusResult> {
    const headers: Record<string, string> = {
      ...(auth?.apiKey      && { 'x-api-key':     auth.apiKey }),
      ...(auth?.bearerToken && { 'Authorization': `Bearer ${auth.bearerToken}` }),
    }

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const result = await checkOnce(blobId, facilitatorUrl, headers)
      if (result) return result

      // Non-terminal — keep polling
      if (attempt < MAX_ATTEMPTS - 1) {
        await new Promise<void>(r => setTimeout(r, POLL_INTERVAL_MS))
      }
    }

    // Cap reached — treat as UNKNOWN
    return { status: 'UNKNOWN', blobId }
  },
}

/** One status call. Returns a final result, or undefined to keep polling. */
async function checkOnce(
  blobId: string,
  facilitatorUrl: string,
  headers: Record<string, string>,
): Promise<SettleStatusResult | undefined> {
  let resp: Response
  let envelope: Envelope
  try {
    resp = await fetch(
      `${facilitatorUrl}/settle/status?blobId=${encodeURIComponent(blobId)}`,
      Object.keys(headers).length ? { headers } : undefined,
    )
    // C1: unwrap response.object
    envelope = await resp.json() as Envelope
  } catch {
    // Network error, timeout or unparseable body — the answer is unknown, ask again
    return undefined
  }

  // A facilitator-side 5xx says nothing about the settlement — ask again
  if (resp.status >= 500) return undefined

  if (resp.status === 404 || !envelope.success) {
    return {
      status: 'UNKNOWN',
      blobId,
      errorCode: envelope.object?.errorCode as number | undefined,
      errorMsg: envelope.object?.errorMsg as string | undefined,
    }
  }

  const obj = envelope.object ?? {}
  const status = obj.status

  if (status === 'CONFIRMED') {
    return { status: 'CONFIRMED', blobId, txHash: obj.txHash as string }
  }
  if (status === 'FAILED') {
    return {
      status: 'FAILED',
      blobId,
      errorCode: obj.errorCode as number,  // C8
      errorMsg: obj.errorMsg as string,    // C7
    }
  }
  if (status === 'EXPIRED') {
    return {
      status: 'EXPIRED',
      blobId,
      errorCode: obj.errorCode as number | undefined,
      errorMsg: obj.errorMsg as string | undefined,
      needsReconciliation: true,
    }
  }
  // PENDING, QUEUED, SUBMITTED or a status this client does not know — keep polling
  return undefined
}
