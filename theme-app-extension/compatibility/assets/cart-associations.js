(function (host) {
  'use strict';
  if (host.QuantityBreaksCart) return;
  const protocol = 'gift-bundles-v1';
  const text = value => typeof value === 'string' && value.length > 0 && value.length <= 256;
  function association(line) {
    if (!Array.isArray(line.properties)) return line.properties == null ? null : false;
    const fields = Object.create(null);
    for (const p of line.properties) {
      if (typeof p?.name !== 'string' || !p.name.startsWith('_qb_')) continue;
      if (Object.hasOwn(fields, p.name) || typeof p.value !== 'string') return false;
      fields[p.name] = p.value;
    }
    if (!Object.keys(fields).length) return null;
    if (fields._qb_protocol !== protocol || !['_qb_campaign', '_qb_context', '_qb_source_product'].every(k => text(fields[k]))) return false;
    const role = fields._qb_role;
    if (!['main', 'gift', 'bundle'].includes(role) || (role !== 'main' && !text(fields._qb_rule)) || (role === 'main' && fields._qb_rule)) return false;
    if (role === 'main' && String(line.product_id ?? '') !== fields._qb_source_product) return false;
    return { role, group: JSON.stringify([fields._qb_campaign, fields._qb_source_product, fields._qb_context]) };
  }
  function plan(cart) {
    if (!Array.isArray(cart?.items)) return [];
    const mains = new Set(), rows = [], identities = new Map();
    for (const line of cart.items) {
      if (!line || !Number.isSafeInteger(line.quantity) || line.quantity < 0) return [];
      const id = line.variant_id ?? line.id;
      if (!text(id)) return [];
      const groupId = line.group_id == null ? null : String(line.group_id);
      const identity = JSON.stringify([id, groupId]);
      identities.set(identity, (identities.get(identity) || 0) + 1);
      const linked = association(line);
      // Incomplete protocol data could hide a qualifying main. Fail closed.
      if (linked === false) return [];
      if (!linked || line.quantity === 0) continue;
      if (linked.role === 'main') mains.add(linked.group);
      else if (text(id) && text(groupId)) rows.push({id, groupId, group:linked.group, identity});
    }
    return rows.filter(row => !mains.has(row.group) && identities.get(row.identity) === 1)
      .map(row => ({...row, signature:JSON.stringify([row.identity, row.group])}));
  }

  const rawFetch = typeof host.fetch === 'function' ? host.fetch.bind(host) : null;
  let activeWrites = 0, generation = 0, running = null, timer = null, dirty = false, drawerOpen = false, themeBound = false;
  const failed = new Set();
  let snapshot = null, snapshotAt = 0;
  const requested = new Map();
  let badgeCart = null, badgeTimer = null;
  const quantityControls = new Map();
  const badgeAnchors = new Set();
  const api = { plan, reconcile, schedule };
  host.QuantityBreaksCart = api;
  function isCartWrite(input, init) {
    try {
      const url = new URL(typeof input === 'string' ? input : input.url, host.location.href);
      if (url.origin !== host.location.origin) return false;
      const path = url.pathname.replace(/\/$/, '');
      const method = (init?.method || input?.method || 'GET').toUpperCase();
      return (/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?cart\/(?:add|change|update|clear)(?:\.js)?$/i.test(path) && (method !== 'GET' || /\/change(?:\.js)?$/.test(path))) ||
        (/^\/ajax\/openapi\/cart\/change$/.test(path) && method === 'POST') ||
        (/^\/api\/carts\/ajax-cart(?:\/(?:add|change|update|clear)(?:\.js)?)?$/.test(path) && method !== 'GET');
    } catch (_) { return false; }
  }
  function completeCart(cart) {
    return Array.isArray(cart?.items) && cart.items.every(line =>
      line && text(line.variant_id ?? line.id) && Number.isSafeInteger(line.quantity) && line.quantity >= 0 && association(line) !== false);
  }
  function remember(cart) {
    snapshot = completeCart(cart) ? cart : null;
    snapshotAt = Date.now();
    if (snapshot) { badgeCart = cart; renderGiftBadges(); }
  }
  function drawerKey(line) {
    const id = line.variant_id ?? line.id;
    // SHOPLINE key contains a hash; group_id is a separate numeric API identifier.
    return text(id) && text(line.key) && line.key.startsWith(`${id}:`) && line.key.length > id.length + 1 ? line.key : null;
  }
  function giftQuantities() {
    const keys = new Map();
    for (const line of badgeCart?.items || []) {
      const key = drawerKey(line);
      if (!key) continue;
      keys.set(key, keys.has(key) ? 0 : association(line)?.role === 'gift' ? line.quantity : 0);
    }
    return keys;
  }
  function renderGiftQuantityLimits(keys) {
    const live = new Set();
    for (const row of host.document.querySelectorAll('.cart-item[data-key]')) {
      const quantity = keys.get(row.getAttribute('data-key'));
      if (!(quantity > 0)) continue;
      for (const control of row.querySelectorAll('button[name="plus"], input[name="quantity"][type="number"]')) {
        live.add(control);
        const attr = control.tagName === 'BUTTON' ? 'disabled' : 'max';
        let state = quantityControls.get(control);
        if (!state) {
          state = {attr, original:control.getAttribute(attr), applied:null};
          quantityControls.set(control, state);
        } else if (control.getAttribute(attr) !== state.applied) {
          // Respect new limits imposed by the theme while our restriction is active.
          state.original = control.getAttribute(attr);
        }
        const nativeMax = Number(state.original);
        const value = attr === 'disabled' ? '' : String(state.original != null && state.original !== '' && Number.isFinite(nativeMax) ? Math.min(quantity, nativeMax) : quantity);
        state.applied = value;
        if (control.getAttribute(attr) !== value) control.setAttribute(attr, value);
      }
    }
    for (const [control, state] of quantityControls) {
      if (live.has(control)) continue;
      if (control.getAttribute(state.attr) === state.applied) {
        if (state.original == null) control.removeAttribute(state.attr);
        else control.setAttribute(state.attr, state.original);
      }
      quantityControls.delete(control);
    }
  }
  function guardGiftQuantity(event) {
    const control = event.target?.closest?.('button[name="plus"], input[name="quantity"][type="number"]');
    const row = control?.closest('.cart-item[data-key]');
    if (!row) return;
    const quantity = giftQuantities().get(row.getAttribute('data-key'));
    if (!(quantity > 0)) return;
    if (control.tagName === 'BUTTON' && event.type !== 'click') return;
    if (control.tagName !== 'BUTTON') {
      if (event.type === 'click' || !(Number(control.value) > quantity)) return;
      control.value = String(quantity);
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function giftBadgeConfig() {
    const node = host.document.querySelector('[data-qb-gift-badge-config]');
    const position = node?.getAttribute('data-position');
    const label = (node?.getAttribute('data-label') || host.document.querySelector('[data-qb-copy="widget.cart_gift_badge"]')?.textContent)?.trim();
    const size = (name, min, max, fallback) => {
      const raw = node?.getAttribute(name), value = Number(raw);
      return raw && Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
    };
    return { enabled:node?.getAttribute('data-enabled') !== 'false',
      showText:node?.getAttribute('data-show-text') !== 'false', showIcon:node?.getAttribute('data-show-icon') !== 'false',
      label:label && label !== 'app_block.widget.cart_gift_badge' && !/^translation missing/i.test(label) ? label : 'Gift',
      position:['top-left','top-right','bottom-left','bottom-right'].includes(position) ? position : 'top-left',
      fontSize:size('data-font-size', 8, 20, 11), iconSize:size('data-icon-size', 8, 24, 14),
      background:node ? node.style.getPropertyValue('--qb-cart-gift-badge-background') || 'transparent' : '',
      color:node?.style.getPropertyValue('--qb-cart-gift-badge-color') || '' };
  }
  function applyGiftBadgeConfig(slot, config) {
    const properties = {
      top:config.position.startsWith('top') ? '0' : 'auto', bottom:config.position.startsWith('bottom') ? '0' : 'auto',
      left:config.position.endsWith('left') ? '0' : 'auto', right:config.position.endsWith('right') ? '0' : 'auto',
      '--qb-cart-gift-badge-font-size':`${config.fontSize}px`, '--qb-cart-gift-badge-icon-size':`${config.iconSize}px`,
      '--qb-cart-gift-badge-background':config.background, '--qb-cart-gift-badge-color':config.color,
    };
    for (const [name, value] of Object.entries(properties)) {
      if (slot.style.getPropertyValue(name) === value) continue;
      if (value) slot.style.setProperty(name, value); else slot.style.removeProperty(name);
    }
  }
  function renderGiftBadges() {
    if (!badgeCart || !host.document) return;
    try {
      const keys = giftQuantities();
      renderGiftQuantityLimits(keys);
      const liveAnchors = new Set();
      const config = giftBadgeConfig();
      for (const row of host.document.querySelectorAll('.cart-item[data-key]')) {
        const picture = row.querySelector('.cart-item__picture');
        const owned = [...row.querySelectorAll('[data-qb-gift-badge]')];
        if (!config.enabled || (!config.showText && !config.showIcon) || !keys.get(row.getAttribute('data-key')) || !picture) {
          owned.forEach(node => node.remove());
          continue;
        }
        let slot = owned.shift();
        owned.forEach(node => node.remove());
        if (!slot) {
          slot = host.document.createElement('div');
          slot.className = 'qb-cart-gift-badge';
          slot.setAttribute('data-qb-gift-badge', '');
          const tag = host.document.createElement('span');
          tag.className = 'qb-cart-gift-badge__text notranslate';
          const icon = host.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          for (const [name, value] of Object.entries({class:'qb-cart-gift-badge__icon', width:'1em', height:'1em', viewBox:'0 0 24 24', fill:'currentColor', 'aria-hidden':'true', focusable:'false'})) icon.setAttribute(name, value);
          const path = host.document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('fill-rule', 'evenodd'); path.setAttribute('clip-rule', 'evenodd'); path.setAttribute('fill', 'currentColor');
          path.setAttribute('d', 'M14.5 2C16.433 2 18 3.567 18 5.5C18 6.03681 17.8791 6.54536 17.6631 7H19C20.6569 7 22 8.34315 22 10V11C22 11.7398 21.5971 12.3835 21 12.7295V18C21 20.2091 19.2091 22 17 22H7C4.79086 22 3 20.2091 3 18V12.7295C2.4029 12.3835 2 11.7398 2 11V10C2 8.34315 3.34315 7 5 7H6.33691C6.12093 6.54536 6 6.03681 6 5.5C6 3.567 7.567 2 9.5 2C10.4797 2 11.3647 2.40311 12 3.05176C12.6353 2.40311 13.5203 2 14.5 2ZM5 18C5 19.1046 5.89543 20 7 20H11V13H5V18ZM13 20H17C18.1046 20 19 19.1046 19 18V13H13V20ZM13 11H20V10C20 9.44771 19.5523 9 19 9H13V11ZM5 9C4.44772 9 4 9.44772 4 10V11H11V9H5ZM9.5 4C8.67157 4 8 4.67157 8 5.5C8 6.32843 8.67157 7 9.5 7H11V5.5C11 4.67157 10.3284 4 9.5 4ZM14.5 4C13.6716 4 13 4.67157 13 5.5V7H14.5C15.3284 7 16 6.32843 16 5.5C16 4.67157 15.3284 4 14.5 4Z');
          icon.appendChild(path); tag.appendChild(icon);
          const label = host.document.createElement('span');
          label.className = 'qb-cart-gift-badge__label';
          tag.appendChild(label);
          slot.appendChild(tag);
        }
        const label = slot.querySelector('.qb-cart-gift-badge__label');
        if (label.textContent !== config.label) label.textContent = config.label;
        for (const [node, visible] of [[label, config.showText], [slot.querySelector('svg'), config.showIcon]]) {
          if (node.hasAttribute('hidden') === visible) {
            if (visible) node.removeAttribute('hidden'); else node.setAttribute('hidden', '');
          }
        }
        if (slot.getAttribute('aria-label') !== config.label) slot.setAttribute('aria-label', config.label);
        applyGiftBadgeConfig(slot, config);
        picture.classList.add('qb-cart-gift-badge-anchor');
        badgeAnchors.add(picture); liveAnchors.add(picture);
        if (slot.parentElement !== picture) picture.appendChild(slot);
      }
      for (const picture of badgeAnchors) {
        if (liveAnchors.has(picture)) continue;
        picture.classList.remove('qb-cart-gift-badge-anchor');
        badgeAnchors.delete(picture);
      }
      if (liveAnchors.size && !host.document.querySelector('[data-qb-cart-gift-badge-styles]')) {
        const style = host.document.createElement('style');
        style.setAttribute('data-qb-cart-gift-badge-styles', '');
        style.textContent = `
:where(.qb-cart-gift-badge-anchor) { position: relative; }
.qb-cart-gift-badge { position: absolute; top: 0; left: 0; z-index: 1; display: inline-flex; max-width: 100%; box-sizing: border-box; pointer-events: none; }
.qb-cart-gift-badge__text { display: inline-flex; align-items: center; justify-content: center; flex-wrap: wrap; max-width: 100%; box-sizing: border-box; gap: 3px; padding: 3px 6px; border-radius: 4px; background: var(--qb-cart-gift-badge-background, linear-gradient(134deg, #E91E63 0%, #FF6584 100%)); color: var(--qb-cart-gift-badge-color, #fff); font-family: inherit; font-size: var(--qb-cart-gift-badge-font-size, 11px); font-weight: 600; line-height: 1.2; white-space: nowrap; text-align: left; }
.qb-cart-gift-badge__label { white-space: normal; overflow-wrap: anywhere; min-width: 0; }
.qb-cart-gift-badge__label[hidden], .qb-cart-gift-badge__icon[hidden] { display: none; }
.qb-cart-gift-badge__icon { flex: none; color: inherit; font-size: var(--qb-cart-gift-badge-icon-size, 14px); }
`;
        (host.document.head || host.document.documentElement).appendChild(style);
      }
    } catch (_) { /* Badge rendering must not interfere with cart operations. */ }
  }
  function requestedRemoval(input, init) {
    // Only the observed drawer change contract is interpreted optimistically.
    // Unknown bodies/identities retain confirmed, read-before-delete cleanup.
    if (!snapshot || activeWrites || running || Date.now() - snapshotAt > 30000) return [];
    try {
      const url = new URL(typeof input === 'string' ? input : input.url, host.location.href);
      if (url.origin !== host.location.origin || url.pathname !== '/ajax/openapi/cart/change' ||
          (init?.method || input?.method || 'GET').toUpperCase() !== 'POST' || typeof init?.body !== 'string') return [];
      const body = JSON.parse(init.body);
      if (body.quantity !== 0 || !text(body.id)) return [];
      const targets = snapshot.items.filter(line => text(String(line.group_id ?? '')) &&
        drawerKey(line) === body.id);
      if (targets.length !== 1 || targets[0].quantity <= 0) return [];
      const main = association(targets[0]);
      if (!main || main.role !== 'main') return [];
      return plan({items:snapshot.items.filter(line => line !== targets[0])})
        .filter(row => row.group === main.group);
    } catch (_) { return []; }
  }
  function removeRequested(candidates) {
    if (!candidates.length) return;
    activeWrites++; changed();
    for (const row of candidates) requested.set(row.signature, row);
    // Start all accessory writes now, without awaiting the main or each other.
    Promise.allSettled(candidates.map(row => request('/cart/update', {
      method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json', Accept:'application/json'},
      body:JSON.stringify({id:row.id, groupId:row.groupId, quantity:0}),
    }))).finally(() => { activeWrites--; changed(); schedule(); });
  }
  function changed() { generation++; snapshot = null; failed.clear(); dirty = true; }
  function schedule() {
    dirty = true;
    bindTheme();
    if (!rawFetch || !host.document || timer || activeWrites) return;
    timer = setTimeout(() => { timer = null; reconcile().catch(() => {}); }, 80);
  }
  async function request(url, init) {
    const controller = new AbortController();
    let deadline;
    try {
      return await Promise.race([
        rawFetch(url, {...init, signal:controller.signal}).then(async response => {
          if (!response.ok) throw Error('Cart request failed');
          return response.json();
        }),
        new Promise((_, reject) => { deadline = setTimeout(() => { controller.abort(); reject(Error('Cart request deadline')); }, 8000); }),
      ]);
    } finally { clearTimeout(deadline); }
  }
  const read = () => request('/api/carts/ajax-cart', {credentials:'same-origin', cache:'no-store', headers:{Accept:'application/json'}});
  function reconcile() {
    if (!rawFetch || !host.document || activeWrites) return Promise.resolve();
    if (running) { dirty = true; return running; }
    dirty = false;
    running = clean().catch(() => {}).finally(() => {
      running = null;
      if (dirty && !activeWrites) schedule();
    });
    return running;
  }
  async function clean() {
    const version = generation;
    const initial = await read();
    if (version !== generation || activeWrites) { dirty = true; return; }
    remember(initial);
    if (requested.size && !completeCart(initial)) return;
    // All observed main/accessory writes have settled before this final read.
    const attempted = [...requested.values()];
    requested.clear();
    for (const row of attempted) failed.add(row.signature);
    const candidates = plan(initial).filter(row => !failed.has(row.signature));
    const removed = attempted.filter(row => !initial.items?.some(line =>
      String(line.variant_id ?? line.id) === row.id && String(line.group_id) === row.groupId));
    let cart = initial;
    for (const candidate of candidates) {
      cart = await read();
      if (version !== generation || activeWrites) { dirty = true; break; }
      if (!plan(cart).some(row => row.signature === candidate.signature)) continue;
      // No blind retry after a possibly committed write; fresh reads confirm it.
      failed.add(candidate.signature);
      let updated;
      try {
        updated = await request('/cart/update', {method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json', Accept:'application/json'},
          body:JSON.stringify({id:candidate.id, groupId:candidate.groupId, quantity:0})});
      } catch (_) { /* The write may have committed. Verify with a complete read. */ }
      // The documented update response includes the complete cart. Reuse it
      // when well formed; uncertain or incomplete responses still need a read.
      const complete = completeCart(updated);
      try { cart = complete ? updated : await read(); } catch (_) { break; }
      if (!Array.isArray(cart?.items)) break;
      if (!cart.items.some(line => String(line.variant_id ?? line.id) === candidate.id && String(line.group_id) === candidate.groupId)) removed.push(candidate);
    }
    if (version === generation && !activeWrites) remember(cart);
    if (removed.length) refresh(cart, removed);
  }
  function bindTheme() {
    if (themeBound || typeof host.themeEventCenter?.addListener !== 'function') return;
    themeBound = true;
    host.themeEventCenter.addListener('cart:opened', () => { drawerOpen = true; schedule(); });
    host.themeEventCenter.addListener('cart:closed', () => { drawerOpen = false; });
    host.themeEventCenter.addListener('variant:added', schedule);
  }
  function refresh(cart, removed) {
    try {
      const event = new host.CustomEvent('quantity-breaks:cart-cleaned', {cancelable:true, detail:{cart, removed}});
      if (!host.document.dispatchEvent(event)) return;
      // Refresh an already-open OS3 drawer without manufacturing add events.
      if (drawerOpen && host.themeEventCenter?.dispatch && typeof host.ThemeEvent === 'function') {
        host.themeEventCenter.dispatch(new host.ThemeEvent('cart:open', {detail:{refresh:true}}));
        return;
      }
      // Full navigation also refreshes OS2.1 drawers, totals and cart-page sections.
      // A theme integration can handle the cancelable event to render in place.
      host.location.reload();
    } catch (_) { /* A theme UI failure must not turn confirmed deletion into a retry. */ }
  }
  if (!host.document || !rawFetch) return;
  for (const name of ['click', 'input', 'change']) host.document.addEventListener(name, guardGiftQuantity, true);
  if (typeof host.MutationObserver === 'function') {
    const observer = new host.MutationObserver(records => {
      const configSelector = '[data-qb-gift-badge-config]';
      if (!badgeCart || badgeTimer || !records.some(record =>
        record.target.matches?.(configSelector) || record.target.closest?.('.cart-item') || [...record.addedNodes, ...record.removedNodes].some(node =>
          node.matches?.('.cart-item, ' + configSelector) || node.querySelector?.('.cart-item, ' + configSelector)))) return;
      badgeTimer = setTimeout(() => { badgeTimer = null; renderGiftBadges(); }, 0);
    });
    observer.observe(host.document.documentElement || host.document, {childList:true, subtree:true, attributes:true, attributeFilter:['data-key', 'disabled', 'max', 'style', 'data-enabled', 'data-show-text', 'data-show-icon', 'data-label', 'data-position', 'data-font-size', 'data-icon-size']});
  }
  host.fetch = function (input, init) {
    if (!isCartWrite(input, init)) return rawFetch(input, init);
    const candidates = requestedRemoval(input, init);
    activeWrites++; changed();
    const finish = () => { activeWrites--; changed(); schedule(); };
    let response;
    try { response = rawFetch(input, init); } catch (error) { finish(); throw error; }
    removeRequested(candidates);
    return response.finally(finish);
  };
  const xhr = host.XMLHttpRequest?.prototype;
  if (xhr) {
    const open = xhr.open, send = xhr.send;
    const writes = new WeakMap();
    xhr.open = function (method, url, ...args) {
      writes.set(this, {url:String(url), method, write:isCartWrite(String(url), {method})});
      return open.call(this, method, url, ...args);
    };
    xhr.send = function (...args) {
      const info = writes.get(this);
      if (!info?.write) return send.apply(this, args);
      const candidates = requestedRemoval(info.url, {method:info.method, body:args[0]});
      activeWrites++; changed(); let ended = false;
      const finish = () => { if (ended) return; ended = true; activeWrites--; changed(); schedule(); };
      this.addEventListener('loadend', finish, {once:true});
      try { const result = send.apply(this, args); removeRequested(candidates); return result; }
      catch (error) { finish(); throw error; }
    };
  }
  for (const name of ['cart:updated', 'cart:refresh', 'quantity-breaks:cart-updated']) host.document.addEventListener(name, schedule);
  host.addEventListener?.('pageshow', schedule);
  host.addEventListener?.('focus', schedule);
  if (host.document.readyState === 'loading') host.document.addEventListener('DOMContentLoaded', schedule, {once:true});
  else schedule();
})(globalThis);
