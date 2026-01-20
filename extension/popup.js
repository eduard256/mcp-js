const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const connectBtn = document.getElementById('connectBtn');
const disconnectBtn = document.getElementById('disconnectBtn');

function updateUI(status) {
  statusDot.className = 'dot ' + status;

  switch (status) {
    case 'connected':
      statusText.textContent = 'Connected';
      connectBtn.disabled = false;
      disconnectBtn.disabled = false;
      break;
    case 'disconnected':
      statusText.textContent = 'Disconnected';
      connectBtn.disabled = false;
      disconnectBtn.disabled = true;
      break;
    case 'connecting':
      statusText.textContent = 'Connecting...';
      connectBtn.disabled = true;
      disconnectBtn.disabled = true;
      break;
  }
}

// Get current status
chrome.runtime.sendMessage({ action: 'getStatus' }, (response) => {
  updateUI(response.status);
});

// Listen for status updates
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'statusUpdate') {
    updateUI(message.status);
  }
});

connectBtn.addEventListener('click', () => {
  updateUI('connecting');
  chrome.runtime.sendMessage({ action: 'reconnect' }, (response) => {
    setTimeout(() => {
      chrome.runtime.sendMessage({ action: 'getStatus' }, (response) => {
        updateUI(response.status);
      });
    }, 1000);
  });
});

disconnectBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'disconnect' }, (response) => {
    updateUI('disconnected');
  });
});
