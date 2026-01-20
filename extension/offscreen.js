// Keep the service worker alive by sending periodic messages
setInterval(() => {
  chrome.runtime.sendMessage({ action: 'keepAlive' }).catch(() => {});
}, 20000);
