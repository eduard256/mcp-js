#!/usr/bin/env node
import { WebSocketServer } from 'ws';
import { createInterface } from 'readline';
import { tools, handleToolCall } from './tools/index.js';

const WS_PORT = 18432;

let extensionSocket = null;
const pendingRequests = new Map();

// WebSocket server for extension
const wss = new WebSocketServer({ port: WS_PORT });

wss.on('connection', (ws) => {
  console.error('[MCP] Extension connected');
  extensionSocket = ws;

  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data.toString());
      const { id, success, result, error } = message;

      if (pendingRequests.has(id)) {
        const { resolve, reject } = pendingRequests.get(id);
        pendingRequests.delete(id);

        if (success) {
          resolve(result);
        } else {
          reject(new Error(error || 'Unknown error'));
        }
      }
    } catch (e) {
      console.error('[MCP] Error parsing message from extension:', e.message);
    }
  });

  ws.on('close', () => {
    console.error('[MCP] Extension disconnected');
    extensionSocket = null;
  });
});

console.error(`[MCP] WebSocket server listening on port ${WS_PORT}`);

// Send command to extension and wait for response
export function sendToExtension(tool, params) {
  return new Promise((resolve, reject) => {
    if (!extensionSocket || extensionSocket.readyState !== 1) {
      reject(new Error('Extension not connected'));
      return;
    }

    const id = crypto.randomUUID();
    pendingRequests.set(id, { resolve, reject });

    extensionSocket.send(JSON.stringify({ id, tool, params }));

    // Timeout after 30 seconds
    setTimeout(() => {
      if (pendingRequests.has(id)) {
        pendingRequests.delete(id);
        reject(new Error('Request timeout'));
      }
    }, 30000);
  });
}

// Handle JSON-RPC request
async function handleRequest(request) {
  const { jsonrpc, id, method, params } = request;

  if (jsonrpc !== '2.0') {
    return { jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid Request' } };
  }

  try {
    switch (method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: {
              tools: {}
            },
            serverInfo: {
              name: 'mcp-js',
              version: '1.0.0'
            }
          }
        };

      case 'notifications/initialized':
        return null; // No response for notifications

      case 'tools/list':
        return {
          jsonrpc: '2.0',
          id,
          result: { tools }
        };

      case 'tools/call':
        const { name, arguments: args } = params;
        const result = await handleToolCall(name, args);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result) }]
          }
        };

      default:
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: 'Method not found' }
        };
    }
  } catch (error) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32000, message: error.message }
    };
  }
}

// Read from stdin
const rl = createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

rl.on('line', async (line) => {
  if (!line.trim()) return;

  try {
    const request = JSON.parse(line);
    const response = await handleRequest(request);

    if (response) {
      console.log(JSON.stringify(response));
    }
  } catch (e) {
    const errorResponse = {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' }
    };
    console.log(JSON.stringify(errorResponse));
  }
});

rl.on('close', () => {
  process.exit(0);
});
