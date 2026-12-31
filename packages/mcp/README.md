# x402-avtr-mcp

MCP (Model Context Protocol) server that gives AI agents (Claude, and any MCP-compatible LLM) automatic x402 payment capabilities on the AvatarChain network.

Three tools exposed:
- **`fetch_with_payment`** — HTTP fetch with automatic 402 payment handling
- **`get_wallet_info`** — return configured wallet address and network
- **`check_payment_capability`** — query AVTR balance from AvatarChain RPC

## Installation

Install from npm:

```bash
npm install -g x402-avtr-mcp
```

Or as a project dependency (without a global install):

```bash
npm install x402-avtr-mcp
```

Either way, the package exposes an `x402-avtr-mcp` binary that starts the MCP server over stdio — this is what an MCP client (Claude or otherwise) launches. A global install puts `x402-avtr-mcp` directly on your `PATH`; a local install runs the same binary via `npx x402-avtr-mcp` from the project directory.

## Quick start (Claude Code / Claude Desktop)

**Option A — Published package (recommended):**

```json
{
  "mcpServers": {
    "x402-avtr": {
      "command": "npx",
      "args": ["-y", "x402-avtr-mcp"],
      "env": {
        "X402_PRIVATE_KEY": "your-ed25519-private-key",
        "X402_ADDRESS":     "AVTR...",
        "X402_NETWORK":     "avatar:testnet"
      }
    }
  }
}
```

Add to:
- **Claude Code**: `~/.claude/settings.json`
- **Claude Desktop**: `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows)

**Option B — Local build (development):**

```bash
pnpm --filter x402-avtr-mcp build
# produces packages/mcp/dist/server-bundle.js
```

```json
{
  "mcpServers": {
    "x402-avtr": {
      "command": "node",
      "args": ["/absolute/path/to/packages/mcp/dist/server-bundle.js"],
      "env": {
        "X402_PRIVATE_KEY": "your-ed25519-private-key",
        "X402_ADDRESS":     "AVTR...",
        "X402_NETWORK":     "avatar:testnet"
      }
    }
  }
}
```

## Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `X402_PRIVATE_KEY` | Yes | — | ED25519 wallet private key |
| `X402_ADDRESS` | Yes | — | AvatarChain wallet address (AVTR…) |
| `X402_NETWORK` | No | `avatar:testnet` | `avatar:mainnet` or `avatar:testnet` (deprecated `zetrix:*` aliases still accepted) |
| `X402_NODE_HOST` | No | auto-derived | RPC node hostname or full URL (e.g. `https://test-node.avatarlabs.si`) |
| `X402_NODE_PORT` | No | _(empty)_ | RPC node port |
| `X402_NODE_SECURE` | No | `false` | `true` for https with a bare hostname; a full `https://` URL in `X402_NODE_HOST` sets it itself |
| `X402_MAX_AMOUNT_PER_REQUEST` | No | _(no limit)_ | Max payment per request in smallest unit |
| `X402_ATP20_DECIMALS` | No | `6` | Decimal places for ATP20 token display |

## Programmatic use

```typescript
import { createMcpTools } from 'x402-avtr-mcp'

const tools = createMcpTools({
  wallet: {
    privateKey: process.env.X402_PRIVATE_KEY!,
    address:    process.env.X402_ADDRESS!,
    network:    'avatar:testnet',
  },
  node: { host: 'https://test-node.avatarlabs.si', port: '' },
})

const result = await tools.fetch_with_payment({ url: 'https://api.example.com/data' })
console.log(result.amountPaidHuman)  // e.g. "0.01 AVTR"
```

## Example prompts

> "Use fetch_with_payment to get data from https://api.example.com/data"

> "Fetch the premium dataset. Pay automatically if required."

### Verify wallet before paying

Ask Claude to check funds before spending:

> "Check my wallet status before fetching the paid resource."

Claude calls `get_wallet_info` and `check_payment_capability` to confirm the wallet is funded, then proceeds with `fetch_with_payment`. The response includes `amountPaidHuman` (e.g. `"0.01 AVTR"`) so Claude can report the exact cost.

## Ecosystem

| Package | Purpose |
|---|---|
| [`x402-avtr-client`](https://www.npmjs.com/package/x402-avtr-client) | Library: `createX402Fetch` for programmatic use in Node.js/browser apps |
| [`x402-avtr-server`](https://www.npmjs.com/package/x402-avtr-server) | Express middleware to gate routes behind AVTR payment |

## Node.js requirement

Node.js ≥ 18.

## License

MIT — [MyEG Services Berhad](https://www.myeg.com.my)
