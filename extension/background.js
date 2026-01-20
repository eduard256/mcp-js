const WS_URL = 'ws://127.0.0.1:18432';
let socket = null;
let reconnectInterval = null;
let manualDisconnect = false;
let keepAliveInterval = null;

// Keep service worker alive
function startKeepAlive() {
  if (keepAliveInterval) return;
  keepAliveInterval = setInterval(() => {
    chrome.runtime.getPlatformInfo(() => {});
  }, 20000);
}

startKeepAlive();

// Create offscreen document to keep service worker alive
async function createOffscreen() {
  try {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['BLOBS'],
      justification: 'Keep service worker alive for WebSocket connection'
    });
  } catch (e) {
    // Document might already exist
  }
}

createOffscreen();

// Use alarms as backup to wake up service worker
chrome.alarms.create('keepAlive', { periodInMinutes: 0.4 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'keepAlive') {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      if (!manualDisconnect) {
        connect();
      }
    }
  }
});

// Tool handlers
const handlers = {
  execute_js: executeJs
};

async function executeJs({ code }) {
  // Get the active tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab) {
    throw new Error('No active tab found');
  }

  if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
    throw new Error('Cannot execute script on this page (chrome:// or extension pages are restricted)');
  }

  // Execute the script on the active tab
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (codeToExecute) => {
      try {
        const result = eval(codeToExecute);
        return { success: true, result: result };
      } catch (error) {
        return { success: false, error: error.message };
      }
    },
    args: [code],
    world: 'MAIN'
  });

  if (results && results[0]) {
    const { result } = results[0];
    if (result.success) {
      return result.result;
    } else {
      throw new Error(result.error);
    }
  }

  throw new Error('No result from script execution');
}

function getStatus() {
  if (socket && socket.readyState === WebSocket.CONNECTING) {
    return 'connecting';
  }
  if (socket && socket.readyState === WebSocket.OPEN) {
    return 'connected';
  }
  return 'disconnected';
}

function broadcastStatus() {
  chrome.runtime.sendMessage({ action: 'statusUpdate', status: getStatus() }).catch(() => {});
}

function connect() {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    socket.close();
  }

  manualDisconnect = false;
  console.log('[MCP Extension] Connecting to', WS_URL);
  broadcastStatus();

  socket = new WebSocket(WS_URL);

  socket.onopen = () => {
    console.log('[MCP Extension] Connected to MCP server');
    if (reconnectInterval) {
      clearInterval(reconnectInterval);
      reconnectInterval = null;
    }
    broadcastStatus();
  };

  socket.onmessage = async (event) => {
    try {
      const message = JSON.parse(event.data);
      const { id, tool, params } = message;

      console.log('[MCP Extension] Received:', tool, params);

      const handler = handlers[tool];
      if (!handler) {
        socket.send(JSON.stringify({
          id,
          success: false,
          error: `Unknown tool: ${tool}`
        }));
        return;
      }

      try {
        const result = await handler(params);
        console.log('[MCP Extension] Result:', result);
        socket.send(JSON.stringify({
          id,
          success: true,
          result: result !== undefined ? result : null
        }));
      } catch (error) {
        console.error('[MCP Extension] Error:', error);
        socket.send(JSON.stringify({
          id,
          success: false,
          error: error.message
        }));
      }
    } catch (e) {
      console.error('[MCP Extension] Failed to parse message:', e);
    }
  };

  socket.onclose = () => {
    console.log('[MCP Extension] Disconnected from MCP server');
    socket = null;
    broadcastStatus();
    if (!manualDisconnect) {
      startReconnect();
    }
  };

  socket.onerror = (error) => {
    console.error('[MCP Extension] WebSocket error:', error);
  };
}

function disconnect() {
  manualDisconnect = true;
  if (reconnectInterval) {
    clearInterval(reconnectInterval);
    reconnectInterval = null;
  }
  if (socket) {
    socket.close();
    socket = null;
  }
  broadcastStatus();
}

function startReconnect() {
  if (reconnectInterval || manualDisconnect) return;

  console.log('[MCP Extension] Will attempt to reconnect every 3 seconds...');
  reconnectInterval = setInterval(() => {
    if (!socket || socket.readyState === WebSocket.CLOSED) {
      connect();
    }
  }, 3000);
}

// Handle messages from popup and offscreen
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.action) {
    case 'getStatus':
      sendResponse({ status: getStatus() });
      break;
    case 'reconnect':
      connect();
      sendResponse({ ok: true });
      break;
    case 'disconnect':
      disconnect();
      sendResponse({ ok: true });
      break;
    case 'keepAlive':
      // Just acknowledge - keeps service worker alive
      sendResponse({ ok: true });
      break;
  }
  return true;
});

// Initial connection
connect();
