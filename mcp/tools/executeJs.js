import { sendToExtension } from '../index.js';

export async function executeJs({ code }) {
  if (!code || typeof code !== 'string') {
    throw new Error('code parameter is required and must be a string');
  }

  const result = await sendToExtension('execute_js', { code });
  return result;
}
