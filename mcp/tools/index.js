import { executeJs } from './executeJs.js';

export const tools = [
  {
    name: 'execute_js',
    description: 'Execute arbitrary JavaScript code on the currently active browser tab. Returns the result of the execution.',
    inputSchema: {
      type: 'object',
      properties: {
        code: {
          type: 'string',
          description: 'JavaScript code to execute on the active tab'
        }
      },
      required: ['code']
    }
  }
];

const handlers = {
  execute_js: executeJs
};

export async function handleToolCall(name, args) {
  const handler = handlers[name];
  if (!handler) {
    throw new Error(`Unknown tool: ${name}`);
  }
  return handler(args);
}
