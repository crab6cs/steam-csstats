'use strict';
const form = document.getElementById('settings');
const input = document.getElementById('key');
const status = document.getElementById('status');
async function showStatus() {
  const {csstApiKey} = await chrome.storage.session.get('csstApiKey');
  status.textContent = csstApiKey
    ? 'Key saved for this Chrome session. Refresh your Steam profile to load stats.'
    : 'No key saved for this Chrome session.';
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  const key = input.value.trim();
  if (!/^[!-~]{1,2048}$/.test(key)) {
    status.textContent = 'Enter a valid API key without spaces.';
    return;
  }
  await chrome.storage.session.set({csstApiKey: key});
  input.value = '';
  await showStatus();
});
document.getElementById('clear').addEventListener('click', async () => {
  await chrome.storage.session.remove('csstApiKey');
  input.value = '';
  await showStatus();
});
showStatus();
