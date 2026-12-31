/**
 * x402-avtr-server — public API
 */

export { paymentMiddleware } from './middleware'
export { FacilitatorVerifyClient } from './facilitator/verify-client'
export { FacilitatorSettleClient } from './facilitator/settle-client'
export { FacilitatorSettleStatusClient } from './facilitator/settle-status-client'
export { XPaymentParser } from './x-payment-parser'
export { PaymentResponseBuilder } from './payment-response-builder'
export {
  AVATAR_NETWORKS,
  DEPRECATED_NETWORK_ALIASES,
  NATIVE_ASSET,
  DEFAULT_FACILITATOR_URLS,
  canonicalNetwork,
} from './networks'
export type { AvatarNetwork } from './networks'
export type {
  PaymentMiddlewareConfig,
  VerifyResult,
  SettleResult,
  SettleSyncResult,
  SettleQueuedResult,
  SettleIdempotentResult,
  SettleStatusResult,
  XPaymentHeader,
  XPaymentPayload,
  SignedTransactionPayload,
  FacilitatorPreparedPayload,
} from './types'
