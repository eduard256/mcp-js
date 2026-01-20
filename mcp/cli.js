#!/usr/bin/env node
import { spawn } from 'child_process';
import { createInterface } from 'readline';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Start MCP server as subprocess
const server = spawn('node', [join(__dirname, 'index.js')], {
  stdio: ['pipe', 'pipe', 'inherit']
});

let requestId = 0;

function sendRequest(method, params = {}) {
  const request = {
    jsonrpc: '2.0',
    id: ++requestId,
    method,
    params
  };
  server.stdin.write(JSON.stringify(request) + '\n');
}

// Read responses from server
const serverRl = createInterface({
  input: server.stdout,
  terminal: false
});

serverRl.on('line', (line) => {
  try {
    const response = JSON.parse(line);
    console.log('\n[Response]', JSON.stringify(response, null, 2));
    promptUser();
  } catch (e) {
    console.log('\n[Server]', line);
  }
});

// CLI interface
const cli = createInterface({
  input: process.stdin,
  output: process.stdout
});

function promptUser() {
  cli.question('\n> ', (input) => {
    input = input.trim();

    if (!input) {
      promptUser();
      return;
    }

    if (input === 'exit' || input === 'quit') {
      console.log('Bye!');
      server.kill();
      process.exit(0);
    }

    if (input === 'help') {
      console.log(`
Commands:
  init              - Initialize MCP connection
  tools             - List available tools
  exec <code>       - Execute JS code (shorthand)
  call <tool> <json> - Call any tool with JSON args
  raw <json>        - Send raw JSON-RPC request
  help              - Show this help
  exit              - Exit CLI
`);
      promptUser();
      return;
    }

    if (input === 'init') {
      sendRequest('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'cli-test', version: '1.0.0' }
      });
      return;
    }

    if (input === 'tools') {
      sendRequest('tools/list');
      return;
    }

    if (input.startsWith('exec ')) {
      const code = input.slice(5);
      sendRequest('tools/call', {
        name: 'execute_js',
        arguments: { code }
      });
      return;
    }

    if (input.startsWith('call ')) {
      const parts = input.slice(5).split(' ');
      const toolName = parts[0];
      const argsJson = parts.slice(1).join(' ') || '{}';
      try {
        const args = JSON.parse(argsJson);
        sendRequest('tools/call', { name: toolName, arguments: args });
      } catch (e) {
        console.log('Invalid JSON:', e.message);
        promptUser();
      }
      return;
    }

    if (input.startsWith('raw ')) {
      try {
        const request = JSON.parse(input.slice(4));
        server.stdin.write(JSON.stringify(request) + '\n');
      } catch (e) {
        console.log('Invalid JSON:', e.message);
        promptUser();
      }
      return;
    }

    // Default: treat as JS code to execute
    sendRequest('tools/call', {
      name: 'execute_js',
      arguments: { code: input }
    });
  });
}

console.log('MCP CLI Test Tool');
console.log('Type "help" for commands, or just type JS code to execute');
console.log('Waiting for extension to connect on port 18432...\n');

// Initialize connection
sendRequest('initialize', {
  protocolVersion: '2024-11-05',
  capabilities: {},
  clientInfo: { name: 'cli-test', version: '1.0.0' }
});
