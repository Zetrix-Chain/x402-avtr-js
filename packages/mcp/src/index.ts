#!/usr/bin/env node
/**
 * x402-avtr-mcp — MCP server entry point.
 * [IMPL] x402-avtr-mcp MCP server
 *
 * Start: node packages/mcp/dist/index.js
 *
 * Env vars:
 *   X402_PRIVATE_KEY            — wallet private key (local mode)
 *   X402_ADDRESS                — wallet/HSM address (required)
 *   X402_NETWORK                — "avatar:testnet" (default) or "avatar:mainnet"; the deprecated
 *                                 aliases "zetrix:testnet" / "zetrix:mainnet" are still accepted
 *   X402_HSM_PASSWORD           — pre-configured HSM password (HSM mode; optional — runtime mode omits this)
 *   X402_HSM_BASE_URL           — override the HSM API base URL (HSM mode; default from X402_NETWORK:
 *                                 https://public-api-sandbox.avatarlabs.si on testnet)
 *   X402_NODE_HOST              — RPC host or full URL (default from X402_NETWORK:
 *                                 https://test-node.avatarlabs.si on testnet, https://node.avatarlabs.si on mainnet)
 *   X402_NODE_PORT              — RPC port (only set when connecting directly to a node IP)
 *   X402_NODE_SECURE            — "true" to use https when X402_NODE_HOST is a bare host (a URL sets it itself)
 *   X402_MAX_AMOUNT_PER_REQUEST — max payment per request in smallest unit
 *   X402_ATP20_DECIMALS         — decimal places for ATP20 tokens (default: 6; the old
 *                                 X402_ZTP20_DECIMALS is still read as a fallback)
 */

import { Server }               from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { createMcpTools } from './mcp-tools'
import { resolveHsmBaseUrl } from './hsm-signer'
import { resolveAtp20Decimals, resolveNetwork, resolveNodeHost } from './defaults'

// ---------------------------------------------------------------------------
// Config from environment
// ---------------------------------------------------------------------------

const privateKey  = process.env.X402_PRIVATE_KEY ?? ''
const address     = process.env.X402_ADDRESS     ?? ''
let network: string
try {
  network = resolveNetwork(process.env.X402_NETWORK)
} catch (e) {
  // Refuse to start rather than guess a network (and pay on the wrong chain).
  console.error(`x402-avtr-mcp: ${(e as Error).message}`)
  process.exit(1)
}
const hsmPassword = process.env.X402_HSM_PASSWORD ?? ''
const hsmBaseUrl  = process.env.X402_HSM_BASE_URL  ?? resolveHsmBaseUrl(network)
const maxAmount     = process.env.X402_MAX_AMOUNT_PER_REQUEST
const atp20Decimals = resolveAtp20Decimals(process.env)

const nodeHost   = process.env.X402_NODE_HOST ?? resolveNodeHost(network)
const nodePort   = process.env.X402_NODE_PORT ?? ''
const nodeSecure = /^(true|1)$/i.test(process.env.X402_NODE_SECURE ?? '')

const wallet = (privateKey && address && network)
  ? { privateKey, address, network }
  : null

const hsmConfig = (!privateKey && address && network)
  ? { address, network, baseUrl: hsmBaseUrl, ...(hsmPassword && { password: hsmPassword }) }
  : undefined

const tools = createMcpTools({
  wallet,
  hsmConfig,
  node:   { host: nodeHost, port: nodePort, secure: nodeSecure },
  policy: maxAmount ? { maxAmountPerRequest: maxAmount } : undefined,
  ...(atp20Decimals !== undefined && { atp20Decimals }),
})

// ---------------------------------------------------------------------------
// MCP server
// ---------------------------------------------------------------------------

const server = new Server(
  { name: 'x402-avtr-mcp', version: '0.1.0' },
  { capabilities: { tools: {} } },
)

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name:        'fetch_with_payment',
      description: 'Perform an HTTP request with automatic x402 payment handling. Pays in AVTR or an ATP20 token (such as JMYR) if the server returns a 402.',
      inputSchema: {
        type: 'object',
        properties: {
          url:         { type: 'string', description: 'Request URL' },
          method:      { type: 'string', description: 'HTTP method (default GET)' },
          headers:     { type: 'object', description: 'Request headers' },
          body:        { type: 'string', description: 'Request body' },
          hsmPassword: { type: 'string', description: 'HSM account password (required when HSM mode is active and X402_HSM_PASSWORD is not configured)' },
        },
        required: ['url'],
      },
    },
    {
      name:        'get_wallet_info',
      description: 'Return the configured wallet address and network.',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name:        'check_payment_capability',
      description: 'Query the AvatarChain RPC node for the wallet balance and report whether payments are possible.',
      inputSchema: {
        type: 'object',
        properties: {
          asset: {
            type: 'string',
            description: '"AVTR" for the native coin balance (default), or an ATP20 contract address (AVTR…) to check a token balance',
          },
        },
      },
    },
  ],
}))

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params

  if (name === 'fetch_with_payment') {
    const result = await tools.fetch_with_payment(args as unknown as Parameters<typeof tools.fetch_with_payment>[0])
    return { content: [{ type: 'text', text: JSON.stringify(result) }] }
  }

  if (name === 'get_wallet_info') {
    return { content: [{ type: 'text', text: JSON.stringify(tools.get_wallet_info()) }] }
  }

  if (name === 'check_payment_capability') {
    const result = await tools.check_payment_capability((args as { asset?: string }) ?? {})
    return { content: [{ type: 'text', text: JSON.stringify(result) }] }
  }

  throw new Error(`Unknown tool: ${name}`)
})

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

const transport = new StdioServerTransport()
server.connect(transport).catch((err: Error) => {
  process.stderr.write(`x402-avtr-mcp: fatal error — ${err.message}\n`)
  process.exit(1)
})
