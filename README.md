# MCP JS

MCP server + Chrome Extension for executing JavaScript on active browser tab.

## Structure

```
mcp-js/
├── mcp/              # MCP Server
│   ├── index.js      # Main server (stdio + WebSocket)
│   ├── cli.js        # CLI for testing
│   └── tools/
│       ├── index.js  # Tools registry
│       └── executeJs.js
└── extension/        # Chrome Extension
    ├── manifest.json
    ├── background.js
    └── icon.png
```

## Setup

### 1. Install MCP server dependencies

```bash
cd mcp
npm install
```

### 2. Load Chrome Extension

1. Open Chrome → `chrome://extensions/`
2. Enable "Developer mode" (top right)
3. Click "Load unpacked"
4. Select the `extension` folder

### 3. Add to Claude Code config

Add to `~/.claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "mcp-js": {
      "command": "node",
      "args": ["/full/path/to/mcp-js/mcp/index.js"]
    }
  }
}
```

## Testing without AI

### CLI Mode

```bash
cd mcp
npm run cli
```

Commands:
- `init` — Initialize MCP
- `tools` — List tools
- `exec <code>` — Execute JS
- Or just type JS code directly

Example:
```
> document.title
> document.body.innerHTML = '<h1>Hello</h1>'
> Array.from(document.querySelectorAll('a')).map(a => a.href)
```

## Tool: execute_js

Executes arbitrary JavaScript on the active browser tab.

**Input:**
```json
{
  "code": "document.title"
}
```

**Output:**
```json
{
  "content": [{"type": "text", "text": "Google"}]
}
```

## Architecture

```
Claude Code ←stdio→ MCP Server ←WebSocket:18432→ Extension → Browser Tab
```

- MCP Server communicates with Claude via stdio (stdin/stdout)
- MCP Server runs WebSocket server on port 18432
- Extension connects to WebSocket and executes code on active tab
