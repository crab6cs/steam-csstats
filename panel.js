globalThis.renderSteamCSStats = async (target, profile, kind, resize) => {
  'use strict';
  const document = target.ownerDocument;
  if (!/^[A-Za-z0-9_.-]+$/.test(profile || '') || !['leetify','faceit'].includes(kind)) {
    target.textContent = 'Invalid profile.'; return;
  }
  const path = `/${encodeURIComponent(profile)}/${kind}`;
  const BASE = 'https://csst.at';
  const visited = new Set();
  const allowedTags = new Set('div span p a img time section article header footer main h1 h2 h3 h4 h5 h6 strong b em i small br hr ul ol li table thead tbody tfoot tr th td caption button input label details summary svg path circle rect line polyline polygon g title defs clippath lineargradient stop use'.split(' '));
  function safeURL(raw) {
    try { const url = new URL(raw, BASE); return url.protocol === 'https:' ? url.href : null; } catch { return null; }
  }
  function sanitize(html) {
    const doc = new DOMParser().parseFromString(html,'text/html');
    for (const element of [...doc.body.querySelectorAll('*')]) {
      if (!allowedTags.has(element.localName.toLowerCase())) { element.remove(); continue; }
      for (const attribute of [...element.attributes]) {
        const name = attribute.name.toLowerCase();
        if (name.startsWith('on') || ['style','srcdoc','srcset','formaction','action','form','is','autofocus'].includes(name)) element.removeAttribute(attribute.name);
        else if (['src','href','xlink:href'].includes(name)) {
          if (attribute.value.startsWith('#') && name !== 'src') continue;
          const url = safeURL(attribute.value);
          if (url) element.setAttribute(attribute.name,url); else element.removeAttribute(attribute.name);
        }
      }
      if (element.localName==='a') {element.target='_blank';element.rel='noopener noreferrer';}
    }
    return doc.body;
  }
  async function getFragment(fragmentPath) {
    const response = await chrome.runtime.sendMessage({type:'fragment',path:fragmentPath});
    if (!response?.ok) throw new Error(response?.error || 'Statistics unavailable');
    return sanitize(response.html);
  }
  function applyOutOfBand(body) {
    for (const update of [...body.querySelectorAll('[hx-swap-oob]')]) {
      const [mode, selector] = update.getAttribute('hx-swap-oob').split(':', 2);
      // HTMX permits a target selector instead of an id on the response node.
      // Restrict it to ids within this panel, never the surrounding Steam page.
      const id = selector?.startsWith('#') ? selector.slice(1) : update.id;
      const destination = [...target.querySelectorAll('[id]')].find(element=>element.id === id);
      update.removeAttribute('hx-swap-oob');
      if (destination) {
        if (mode === 'innerHTML') destination.replaceChildren(...update.childNodes);
        else destination.replaceWith(update);
      } else update.remove();
    }
  }
  function renderProComparisons() {
    for (const button of target.querySelectorAll('[data-pro-distribution]')) {
      if (button.dataset.comparisonReady) continue;
      try {
        const data = JSON.parse(button.dataset.proDistribution);
        if (!Number.isFinite(data.value) || typeof data.higher !== 'boolean') continue;
        const players = (Array.isArray(data.players) ? data.players : [])
          .filter(player => Number.isFinite(player.value)).slice(0, 200);
        if (!players.length) continue;
        const count = players.filter(player => data.higher ? data.value > player.value : data.value < player.value).length;
        const standing = count === 0 ? `behind all ${players.length} pros` : `beats ${count} of ${players.length} pros`;
        const summary = document.createElement('span');
        summary.className = 'csstats-pro-summary'; summary.textContent = standing;
        const bar = document.createElement('span'); bar.className = 'csstats-pro-bar';
        bar.setAttribute('aria-hidden', 'true');
        const values = players.map(player => player.value).concat(data.value);
        const low = Math.min(...values), high = Math.max(...values);
        const position = value => high === low ? 50 : 4 + 92 * (value - low) / (high - low);
        for (const player of players) {
          const tick = document.createElement('span'); tick.className = 'csstats-pro-tick';
          tick.style.left = `${position(player.value)}%`; bar.append(tick);
        }
        const marker = document.createElement('span'); marker.className = 'csstats-pro-marker';
        marker.style.left = `${position(data.value)}%`; bar.append(marker);
        button.querySelector('.pro-metric__hint')?.remove();
        button.append(bar);
        button.closest('div')?.append(summary);
        const decimals = Number.isInteger(data.decimals) ? Math.max(0, Math.min(4, data.decimals)) : 1;
        const format = value => `${value.toFixed(decimals)}${data.unit || ''}`;
        button.title = `${data.title || 'Metric'}: ${format(data.value)}; ${standing}. ${data.higher ? 'Higher' : 'Lower'} is better.\n` +
          players.slice().sort((a,b) => data.higher ? b.value-a.value : a.value-b.value)
            .map(player => `${player.name}: ${format(player.value)}`).join('\n');
        button.setAttribute('aria-label', `${data.title || 'Metric'} ${format(data.value)}: ${standing}`);
        button.removeAttribute('aria-haspopup'); button.removeAttribute('aria-controls');
        button.dataset.comparisonReady = 'true';
      } catch (error) { console.warn('Could not render pro benchmark', error); }
    }
  }
  function finishSkeletons(error) {
    for (const skeleton of target.querySelectorAll('.data-skeleton')) {
      skeleton.classList.remove('data-skeleton', 'data-skeleton--value');
      skeleton.removeAttribute('aria-hidden'); skeleton.removeAttribute('role');
      skeleton.textContent = '—';
      skeleton.title = error || 'This statistic is not available from the provider.';
    }
  }
  async function loadLeetifyExtra() {
    // This is a separate page-level request on csst.at, not necessarily an
    // hx-get descendant of the .leetify card. Always request it explicitly.
    const extraPath = `/${encodeURIComponent(profile)}/leetify-extra`;
    visited.add(new URL(extraPath, BASE).href);
    try {
      applyOutOfBand(await getFragment(extraPath));
      // A replaced preaim/TTD element may have contained a rendered summary.
      target.querySelectorAll('.csstats-pro-summary').forEach(node => node.remove());
      target.querySelectorAll('[data-comparison-ready]').forEach(node => {
        delete node.dataset.comparisonReady;
        node.querySelector('.csstats-pro-bar')?.remove();
      });
      finishSkeletons();
    } catch (error) {
      console.warn(`Could not load ${extraPath}`, error);
      finishSkeletons(`Extra Leetify statistics unavailable: ${error.message}`);
      const note = document.createElement('p'); note.className = 'panel-message';
      note.setAttribute('role', 'status');
      note.textContent = `Extra Leetify statistics unavailable: ${error.message}. `;
      const retry = document.createElement('button'); retry.type = 'button'; retry.textContent = 'Retry';
      retry.addEventListener('click', async () => {
        retry.disabled = true; note.remove(); await loadLeetifyExtra(); renderProComparisons(); resize();
      });
      note.append(retry); target.append(note);
    }
    renderProComparisons(); resize();
  }
  async function loadExtras() {
    // Reproduce only automatic read-only fragment loads. Never run remote scripts.
    const nodes = [...target.querySelectorAll('[hx-get]')].filter(node=> /\b(load|intersect)\b/.test(node.getAttribute('hx-trigger') || ''));
    for (const node of nodes.slice(0,12)) {
      const url = safeURL(node.getAttribute('hx-get'));
      if (!url || new URL(url).origin !== BASE || visited.has(url)) continue;
      visited.add(url);
      try {
        const body = await getFragment(new URL(url).pathname + new URL(url).search);
        // Apply HTMX's out-of-band metric replacements in place, not as header rows.
        applyOutOfBand(body);
        if ((node.getAttribute('hx-swap') || '').startsWith('outerHTML')) node.replaceWith(...body.childNodes);
        else node.replaceChildren(...body.childNodes);
      } catch {node.textContent='—';}
      resize();
    }
    for (const node of target.querySelectorAll('*')) {
      for(const attr of [...node.attributes]) if(attr.name.startsWith('hx-')) node.removeAttribute(attr.name);
    }
  }
  function renderApiStats(metrics) {
    const card = document.createElement('section');
    card.className = kind;
    const title = document.createElement('h2');
    title.textContent = kind === 'leetify' ? 'Leetify' : 'FACEIT';
    const list = document.createElement('dl');
    for (const [label, value] of metrics) {
      if (!(Number.isFinite(value) || (typeof value === 'string' && value.trim()))) continue;
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = typeof value === 'number' ? value.toLocaleString(undefined, {maximumFractionDigits: 2}) : value;
      list.append(term, detail);
    }
    if (!list.childElementCount) throw new Error('The API returned no supported stats for this profile');
    card.append(title, list);
    target.replaceChildren(card);
  }
  async function start() {
    try {
      const stylePromise = chrome.runtime.sendMessage({type:'stylesheet'}).then(response=>{
        if(response?.ok && typeof response.css === 'string') {
          const style=document.createElement('style');style.textContent=response.css;
          document.head.prepend(style);
        }
      }).catch(()=>{});
      const api = await chrome.runtime.sendMessage({type: 'api-stats', profile, kind});
      if (!api?.ok) throw new Error(api?.error || 'Could not load API statistics');
      if (api.available) {
        renderApiStats(api.metrics);
        await stylePromise;
        resize();
        return;
      }
      const body = await getFragment(path);
      if (!body.textContent.trim()) throw new Error('No statistics found for this profile');
      // Exclude sidebar avatar/rank updates included alongside the provider card.
      const card = body.querySelector(`.${kind}`);
      if (card) target.replaceChildren(card);
      else {
        for (const extra of body.querySelectorAll('[hx-swap-oob]')) extra.remove();
        target.replaceChildren(...body.childNodes);
      }
      renderProComparisons(); resize();
      if (kind === 'leetify') await loadLeetifyExtra();
      await loadExtras(); await stylePromise; resize();
    } catch(error) {
      const message=document.createElement('p');message.className='panel-message';
      message.textContent=`Could not load ${kind === 'leetify' ? 'Leetify' : 'FACEIT'} stats: ${error.message}. `;
      const link=document.createElement('a');link.textContent='Open on csst.at';link.href=`${BASE}/profile/${encodeURIComponent(profile)}`;link.target='_blank';link.rel='noopener noreferrer';
      const retry=document.createElement('button');retry.textContent='Retry';retry.type='button';
      retry.addEventListener('click',()=>{visited.clear();start();});
      message.append(link, ' ', retry);target.replaceChildren(message);resize();
    }
  }
  const observer = new ResizeObserver(resize);observer.observe(target);
  target.addEventListener('load',resize,true);
  await start();
  return () => {observer.disconnect();target.removeEventListener('load',resize,true);};
};
