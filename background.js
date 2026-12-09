'use strict';
const BASE = 'https://csst.at';
const cache = new Map();
let cssURL;
function apiMetrics(data, kind, key) {
    const stats = kind === 'leetify' ? data?.leetify : (data?.faceit ?? data?.player ?? data);
    const game = stats?.games?.cs2 ?? stats?.cs2 ?? stats;
    const metrics = kind === 'leetify' ? [
      ['Aim Rating', stats?.aimRating],
      ['Leetify Rating', stats?.leetifyRating],
      ['Utility Rating', stats?.utilityRating],
      ['K/D', stats?.kdRatio],
      ['Win Rate', stats?.winRate],
      ['Matches', stats?.matchesPlayed],
      ['Preaim', stats?.preaim],
      ['Reaction Time', stats?.reactionTime]
    ] : [
      ['Nickname', stats?.nickname ?? game?.nickname],
      ['Level', game?.skill_level ?? game?.level],
      ['Elo', game?.faceit_elo ?? game?.elo],
      ['Region', game?.region]
    ];
    return metrics.filter(([, value]) =>
      Number.isFinite(value) || (typeof value === 'string' && value.trim() && !value.includes(key)));
}
async function fetchApiStats(profile, kind) {
  const {csstApiKey} = await chrome.storage.session.get('csstApiKey');
  if (!csstApiKey) return {available: false};
  if (!/^[!-~]{1,2048}$/.test(csstApiKey)) throw new Error('The saved API key has invalid characters');
  const url = new URL(`/${encodeURIComponent(profile)}/${kind}`, 'https://api.csst.at');
  const response = await fetch(url, {
    headers: {Authorization: `Bearer ${csstApiKey}`, Accept: 'application/json'},
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(20000)
  }).catch(() => null);
  if (!response) throw new Error('Could not reach the csst.at API');
  if (response.status === 401) throw new Error('The saved API key was rejected');
  if (response.status === 403) throw new Error('The API denied access to this endpoint');
  if (!response.ok) throw new Error(`The API returned HTTP ${response.status}`);
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== 'object') throw new Error('The API returned an invalid response');
  return {available: true, metrics: apiMetrics(data, kind, csstApiKey)};
}
async function fetchText(path) {
  const url = new URL(path, BASE);
  if (url.origin !== BASE) throw new Error('Invalid stats URL');
  const cached = cache.get(url.href);
  if (cached && Date.now() - cached.time < 60000) return cached.text;
  const response = await fetch(url.href, {credentials: 'omit', signal: AbortSignal.timeout(20000)});
  if (response.headers?.get('cf-mitigated') === 'challenge') throw new Error('csst.at requires browser verification. Open the full profile, complete verification, then retry');
  if (!response.ok) throw new Error(`Stats service returned ${response.status}`);
  if (new URL(response.url).origin !== BASE) throw new Error('Unexpected redirect');
  const text = await response.text();
  if (/\/cdn-cgi\/challenge-platform\/|<title>Just a moment\.\.\.<\/title>/i.test(text)) throw new Error('csst.at requires browser verification. Open the full profile, complete verification, then retry');
  if (text.length > 2000000) throw new Error('Stats response too large');
  cache.set(url.href, {text, time:Date.now()});
  if (cache.size > 80) cache.delete(cache.keys().next().value);
  return text;
}
async function stylesheet() {
  // Bundle the inspected provider layout: homepage verification must not turn
  // either card into unstyled HTML. panel.css supplies our scoped overrides.
  const sheets = await Promise.all(['provider.css', 'panel.css'].map(async name => {
    const response = await fetch(chrome.runtime.getURL(name));
    if (!response.ok) throw new Error('Could not load bundled statistics styles');
    return response.text();
  }));
  return sheets.join('\n');
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  // Only our content script on a Steam profile may use the service proxy.
  if (sender.id !== chrome.runtime.id || !/^https:\/\/steamcommunity\.com\/(?:id|profiles)\/[A-Za-z0-9_%.-]+\/?(?:[?#].*)?$/.test(sender.url || '')) return;
  if (message?.type === 'api-stats' &&
      /^[A-Za-z0-9_.-]+$/.test(message.profile || '') &&
      ['leetify', 'faceit'].includes(message.kind)) {
    fetchApiStats(message.profile, message.kind).then(
      result => respond({ok: true, ...result}),
      error => respond({ok: false, error: error.message})
    );
    return true;
  }
  if (message?.type === 'stylesheet') {
    stylesheet().then(css=>respond({ok:true,css}),error=>respond({ok:false,error:error.message}));
    return true;
  }
  if (message?.type === 'fragment' && typeof message.path === 'string') {
    // Only read public statistics fragments; never accept arbitrary URLs or writes.
    if (!/^\/[A-Za-z0-9_%.-]+\/(?:leetify(?:-extra)?|faceit(?:-history)?|game-coordinator)(?:\?[^#]*)?$/.test(message.path)) {
      respond({ok:false,error:'Unsupported statistics endpoint'}); return;
    }
    fetchText(message.path).then(html=>respond({ok:true,html}),error=>respond({ok:false,error:error.message}));
    return true;
  }
});
async function updateBadge() {
  const {enabled = true} = await chrome.storage.local.get('enabled');
  await chrome.action.setBadgeText({text: enabled ? 'ON' : 'OFF'});
  await chrome.action.setBadgeBackgroundColor({color:enabled ? '#3278a5' : '#59616b'});
  await chrome.action.setTitle({title:`Steam profile CS stats: ${enabled ? 'on' : 'off'} — click to toggle`});
}
chrome.action.onClicked.addListener(async()=>{
  const {enabled = true} = await chrome.storage.local.get('enabled');
  await chrome.storage.local.set({enabled:!enabled});
});
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local' && changes.enabled) updateBadge();});
chrome.runtime.onInstalled.addListener(updateBadge);
chrome.runtime.onStartup.addListener(updateBadge);
