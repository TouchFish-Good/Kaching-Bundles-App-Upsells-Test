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
  function renderGiftBadges() {
    if (!badgeCart || !host.document) return;
    try {
      const keys = giftQuantities();
      renderGiftQuantityLimits(keys);
      for (const row of host.document.querySelectorAll('.cart-item[data-key]')) {
        const options = row.querySelector('.cart-item__options');
        const owned = [...row.querySelectorAll('[data-qb-gift-badge]')];
        const native = [...row.querySelectorAll('.sales-gift-custom-tag')].some(tag => !tag.closest('[data-qb-gift-badge]'));
        if (!keys.get(row.getAttribute('data-key')) || !options || native) {
          owned.forEach(node => node.remove());
          continue;
        }
        let slot = owned.shift();
        owned.forEach(node => node.remove());
        if (!slot) {
          slot = host.document.createElement('div');
          slot.className = 'slot-cart-item-info';
          slot.setAttribute('data-qb-gift-badge', '');
          const tag = host.document.createElement('span');
          tag.className = 'sales-gift-custom-tag notranslate';
          tag.setAttribute('style', 'background-color: var(--plugin-gift-color_discount_5); color: var(--plugin-gift-color_discount);');
          tag.textContent = 'Free Gift';
          slot.appendChild(tag);
        }
        if (options.nextElementSibling !== slot) options.after(slot);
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
      if (!badgeCart || badgeTimer || !records.some(record =>
        record.target.closest?.('.cart-item') || [...record.addedNodes].some(node =>
          node.matches?.('.cart-item') || node.querySelector?.('.cart-item')))) return;
      badgeTimer = setTimeout(() => { badgeTimer = null; renderGiftBadges(); }, 0);
    });
    observer.observe(host.document.documentElement || host.document, {childList:true, subtree:true, attributes:true, attributeFilter:['data-key', 'disabled', 'max']});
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
