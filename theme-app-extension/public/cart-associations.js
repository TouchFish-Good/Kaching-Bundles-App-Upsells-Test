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
  const api = { plan, reconcile, schedule, sourceUpdates };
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
  const badgeKinds = ['gift', 'bundle', 'multi'];
  const badgeSelector = badgeKinds.map(kind => `[data-qb-${kind}-badge]`).join(', ');
  const badgeConfigSelector = badgeKinds.map(kind => `[data-qb-${kind}-badge-config]`).join(', ');
  const badgeDefaults = {
    gift:{label:'Gift', iconSize:14, background:'linear-gradient(134deg, #E91E63 0%, #FF6584 100%)'},
    bundle:{label:'Bundle', iconSize:18, background:'linear-gradient(134deg, #7C3AED 0%, #C084FC 100%)'},
    multi:{label:'Multi-buy', iconSize:18, background:'linear-gradient(135deg, #6d57ff 0%, #280c91 100%)'},
  };
  let badgeDiscountIds = new Set();
  function discountedByApp(line) {
    return Array.isArray(line.line_level_discount_allocations) && line.line_level_discount_allocations.some(allocation => {
      const amount = allocation?.amount, application = allocation?.discount_application;
      if ((typeof amount !== 'number' && typeof amount !== 'string') || !Number.isFinite(Number(amount)) || Number(amount) <= 0 || !application) return false;
      const activity = application.activity_seq, promotion = application.promotion_seq;
      // IDs are long decimal strings; never coerce through Number or match editable titles.
      return text(activity) && text(promotion) && activity === promotion && badgeDiscountIds.has(activity);
    });
  }
  async function readBadgeDiscountIds(cart) {
    if (!cart?.items?.some(line => line.properties?.some(p => p.name === 'Discount Source') || (Array.isArray(line.line_level_discount_allocations) && line.line_level_discount_allocations.some(a => Number(a?.amount) > 0)))) return {ids:new Set(),sources:[]};
    const config = host.document.querySelector('[data-qb-cart-shop], [data-qb-cart-shop-id]');
    const shop = config?.getAttribute('data-qb-cart-shop') || host.Shopline?.handle;
    const shopId = config?.getAttribute('data-qb-cart-shop-id');
    const query = new URLSearchParams();
    if (shopId) query.set('shopId', shopId);
    else if (typeof shop === 'string') query.set('shop', shop.replace(/\.myshopline\.com$/i, ''));
    else return {ids:new Set(),sources:[]};
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await rawFetch('https://app-test.vswwy.cn/public/quantity-breaks/cart-badges?' + query, {credentials:'omit', signal:controller.signal});
      if (!response.ok) return {ids:new Set(),sources:[]};
      const payload = await response.json();
      if (payload?.version !== 1 || !Array.isArray(payload.discountIds) || !payload.discountIds.every(text)) return {ids:new Set(),sources:[]};
      return {ids:new Set(payload.discountIds),sources:Array.isArray(payload.sources) ? payload.sources.filter(p => text(p?.id) && text(p?.campaignId) && typeof p?.name === 'string') : []};
    } catch (_) { return {ids:new Set(),sources:[]}; }
    finally { clearTimeout(timeout); }
  }
  function sourceUpdates(cart, sources) {
    if (!completeCart(cart) || !/^[A-Z]{3}$/.test(cart.currency || '')) return [];
    let decimals;
    try { decimals = new Intl.NumberFormat('en', {style:'currency',currency:cart.currency}).resolvedOptions().maximumFractionDigits; } catch (_) { return []; }
    const scale = 10 ** decimals, updates = [], identities = new Map();
    for (const row of cart.items) {
      const key = JSON.stringify([row.variant_id ?? row.id, String(row.group_id ?? '')]);
      identities.set(key, (identities.get(key) || 0) + 1);
    }
    for (const row of cart.items) {
      if (!Array.isArray(row.properties) || !(row.quantity > 0) || !text(String(row.group_id ?? ''))) continue;
      const id = row.variant_id ?? row.id, groupId = String(row.group_id);
      if (identities.get(JSON.stringify([id,groupId])) !== 1) continue;
      const properties = row.properties.filter(p => p?.name === 'Discount Source');
      if (properties.length !== 1) continue;
      const property = properties[0];
      if (!['text','link'].includes(property.type) || property.roleVisibility !== 'merchant') continue;
      let campaignId;
      if (property.type === 'text') {
        const markers = row.properties.filter(p => p?.name === '_qb_campaign');
        if (markers.length === 1 && text(markers[0].value)) campaignId = markers[0].value;
        else {
          const badges = row.properties.filter(p => p?.name === '_quantity_breaks_badge');
          if (badges.length !== 1) continue;
          try { const badge = JSON.parse(badges[0].value); if (badge.version !== 1 || !text(badge.campaignId)) continue; campaignId = badge.campaignId; } catch (_) { continue; }
        }
      } else try {
        if (!Array.isArray(property.urls) || property.urls.length !== 1) continue;
        const url = new URL(property.urls[0]), shop = host.document.querySelector('[data-qb-cart-shop]')?.getAttribute('data-qb-cart-shop')?.replace(/\.myshopline\.com$/i,'') || host.Shopline?.handle;
        if (url.protocol !== 'https:' || url.hostname !== shop + '.myshopline.com' || url.pathname !== '/admin/apps/duojianzhekou-ceshihuanjing') continue;
        const match = url.searchParams.get('path')?.match(/^\/quantity-breaks\/campaigns\/([^/]+)\/edit$/); if (!match) continue;
        campaignId = decodeURIComponent(match[1]);
      } catch (_) { continue; }
      const source = sources.find(source => source.campaignId === campaignId); if (!source) continue;
      if (row.line_level_discount_allocations != null && !Array.isArray(row.line_level_discount_allocations)) continue;
      let minor = 0, valid = true;
      for (const allocation of row.line_level_discount_allocations || []) {
        const app = allocation?.discount_application;
        if (app?.activity_seq !== source.id || app?.promotion_seq !== source.id) continue;
        const raw = allocation.amount, value = Number(raw), scaled = value * scale, rounded = Math.round(scaled);
        if (!['string','number'].includes(typeof raw) || String(raw).trim() === '' || !Number.isFinite(value) || value < 0 || !Number.isSafeInteger(rounded) || Math.abs(scaled-rounded) > 0.00001 || !Number.isSafeInteger(minor+rounded)) {valid=false;break;}
        minor += rounded;
      }
      if (!valid) continue;
      const value = source.name + '｜' + cart.currency + ' ' + (minor / scale).toFixed(decimals);
      const sourceLinks = row.properties.some(p => ['Gift Source','Bundle Source'].includes(p?.name) && p.roleVisibility === 'merchant' && p.type === 'link');
      if (property.value === value && property.type === 'text' && !property.urls?.length && !sourceLinks) continue;
      const output = [];
      for (const p of row.properties) {
        if (!p || typeof p.name !== 'string' || typeof p.value !== 'string' || !['text','link','picture'].includes(p.type) || p.export != null) {valid=false;break;}
        const copy = {};
        for (const key of ['name','value','type','urls','extInfo','additional']) if (p[key] != null) copy[key] = p[key];
        if (['none','merchant','customer','all'].includes(p.roleVisibility)) copy.roleVisibility=p.roleVisibility;
        else if (p.roleVisibility == null || p.roleVisibility === '') { if(p.show != null)copy.show=p.show; } else {valid=false;break;}
        if (p === property) { delete copy.urls; output.push({...copy,value,type:'text'}); }
        else if (['Gift Source','Bundle Source'].includes(p.name) && p.roleVisibility === 'merchant' && p.type === 'link') { delete copy.urls; output.push({...copy,type:'text'}); }
        else output.push(copy);
      }
      // Legacy storefront validation may require quantity even for properties.
      // Reconcile recomputes this payload from a fresh cart and cancels on observed writes.
      if (valid) updates.push({id,groupId,quantity:row.quantity,properties:output});
    }
    return updates;
  }
  function cartBadgeRoles() {
    const roles = new Map();
    for (const line of badgeCart?.items || []) {
      const key = drawerKey(line);
      if (!key) continue;
      const linked = association(line);
      const kind = linked?.role === 'gift' || linked?.role === 'bundle' ? linked.role : discountedByApp(line) ? 'multi' : null;
      roles.set(key, roles.has(key) || !(line.quantity > 0) ? null : kind);
    }
    return roles;
  }
  function badgeConfig(kind) {
    const node = host.document.querySelector(`[data-qb-${kind}-badge-config]`);
    const position = node?.getAttribute('data-position');
    const key = `app_block.widget.cart_${kind}_badge`;
    const label = (node?.getAttribute('data-label') || host.document.querySelector(`[data-qb-copy="widget.cart_${kind}_badge"]`)?.textContent)?.trim();
    const size = (name, min, max, fallback) => {
      const raw = node?.getAttribute(name), value = Number(raw);
      return raw && Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
    };
    return { enabled:node?.getAttribute('data-enabled') !== 'false',
      showText:node?.getAttribute('data-show-text') !== 'false', showIcon:node?.getAttribute('data-show-icon') !== 'false',
      label:label && label !== key && !/^translation missing/i.test(label) ? label : badgeDefaults[kind].label,
      position:['top-left','top-right','bottom-left','bottom-right','product-info'].includes(position) ? position : 'top-left',
      fontSize:size('data-font-size', 8, 20, 11), iconSize:size('data-icon-size', 8, 24, badgeDefaults[kind].iconSize), radius:size('data-radius', 0, 24, 4),
      background:node ? node.style.getPropertyValue(`--qb-cart-${kind}-badge-background`) || 'transparent' : '',
      color:node?.style.getPropertyValue(`--qb-cart-${kind}-badge-color`) || '' };
  }
  function applyBadgeConfig(slot, kind, config, inline = false) {
    const prefix = `--qb-cart-${kind}-badge-`;
    const properties = {
      top:inline ? '' : config.position.startsWith('top') ? '0' : 'auto', bottom:inline ? '' : config.position.startsWith('bottom') ? '0' : 'auto',
      left:inline ? '' : config.position.endsWith('left') ? '0' : 'auto', right:inline ? '' : config.position.endsWith('right') ? '0' : 'auto',
      [prefix+'font-size']:`${config.fontSize}px`, [prefix+'icon-size']:`${config.iconSize}px`, [prefix+'radius']:`${config.radius}px`,
      [prefix+'background']:config.background, [prefix+'color']:config.color,
    };
    for (const [name, value] of Object.entries(properties)) {
      if (slot.style.getPropertyValue(name) === value) continue;
      if (value) slot.style.setProperty(name, value); else slot.style.removeProperty(name);
    }
  }
  function createBadge(kind) {
    const doc = host.document, prefix = `qb-cart-${kind}-badge`;
    const slot = doc.createElement('div'); slot.className = prefix; slot.setAttribute(`data-qb-${kind}-badge`, '');
    const tag = doc.createElement('span'); tag.className = `${prefix}__text notranslate`;
    const icon = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const attrs = {class:`${prefix}__icon`, width:'1em', height:'1em', viewBox:kind === 'bundle' ? '0 0 32 32' : '0 0 24 24', fill:kind === 'gift' ? 'currentColor' : 'none', 'aria-hidden':'true', focusable:'false'};
    if (kind !== 'gift') Object.assign(attrs, {stroke:'currentColor', 'stroke-width':kind === 'bundle' ? '1.8' : '1.6', 'stroke-linecap':'round', 'stroke-linejoin':'round'});
    for (const [name, value] of Object.entries(attrs)) icon.setAttribute(name, value);
    const paths = kind === 'gift' ? ['M14.5 2C16.433 2 18 3.567 18 5.5C18 6.03681 17.8791 6.54536 17.6631 7H19C20.6569 7 22 8.34315 22 10V11C22 11.7398 21.5971 12.3835 21 12.7295V18C21 20.2091 19.2091 22 17 22H7C4.79086 22 3 20.2091 3 18V12.7295C2.4029 12.3835 2 11.7398 2 11V10C2 8.34315 3.34315 7 5 7H6.33691C6.12093 6.54536 6 6.03681 6 5.5C6 3.567 7.567 2 9.5 2C10.4797 2 11.3647 2.40311 12 3.05176C12.6353 2.40311 13.5203 2 14.5 2ZM5 18C5 19.1046 5.89543 20 7 20H11V13H5V18ZM13 20H17C18.1046 20 19 19.1046 19 18V13H13V20ZM13 11H20V10C20 9.44771 19.5523 9 19 9H13V11ZM5 9C4.44772 9 4 9.44772 4 10V11H11V9H5ZM9.5 4C8.67157 4 8 4.67157 8 5.5C8 6.32843 8.67157 7 9.5 7H11V5.5C11 4.67157 10.3284 4 9.5 4ZM14.5 4C13.6716 4 13 4.67157 13 5.5V7H14.5C15.3284 7 16 6.32843 16 5.5C16 4.67157 15.3284 4 14.5 4Z'] : kind === 'bundle' ? ['M15 3 27 9V18 M15 3 3 9V22L15 28 18 26.5 M3 9 15 15 27 9 M15 15V28 M9 6 21 12', 'M20.5 25H29.5 M25 20.5V29.5'] : ['M12 2 22 7 12 12 2 7Z', 'M2 12 12 17 22 12', 'M2 17 12 22 22 17'];
    for (const d of paths) {
      const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', d);
      if (kind === 'gift') { path.setAttribute('fill-rule', 'evenodd'); path.setAttribute('clip-rule', 'evenodd'); path.setAttribute('fill', 'currentColor'); }
      icon.appendChild(path);
    }
    const label = doc.createElement('span'); label.className = `${prefix}__label`;
    tag.append(icon, label); slot.appendChild(tag); return slot;
  }
  function renderGiftBadges() {
    if (!badgeCart || !host.document) return;
    try {
      renderGiftQuantityLimits(giftQuantities());
      const roles = cartBadgeRoles(), liveAnchors = new Set();
      const configs = Object.fromEntries(badgeKinds.map(kind => [kind, badgeConfig(kind)]));
      const legacy = !!host.document.querySelector('[data-qb-cart-shop-id]') || String(host.Shopline?.themeTypeVersion) === '2.1';
      for (const row of host.document.querySelectorAll('.cart-item[data-key]')) {
        const kind = roles.get(row.getAttribute('data-key')), config = configs[kind];
        const inline = legacy || config?.position === 'product-info';
        const picture = legacy ? row.querySelector('.cart-item__details') : inline ? row.querySelector('.cart-item__product-infos-text') : row.querySelector('.cart-item__picture');
        const owned = [...row.querySelectorAll(badgeSelector)];
        const visible = config?.enabled && (config.showText || config.showIcon) && picture;
        const slot = visible && owned.find(node => node.hasAttribute(`data-qb-${kind}-badge`)) || null;
        owned.filter(node => node !== slot).forEach(node => node.remove());
        if (!visible) continue;
        const badge = slot || createBadge(kind), prefix = `qb-cart-${kind}-badge`;
        const label = badge.querySelector(`.${prefix}__label`);
        if (label.textContent !== config.label) label.textContent = config.label;
        for (const [node, shown] of [[label, config.showText], [badge.querySelector('svg'), config.showIcon]]) {
          if (node.hasAttribute('hidden') === shown) {
            if (shown) node.removeAttribute('hidden'); else node.setAttribute('hidden', '');
          }
        }
        if (badge.getAttribute('aria-label') !== config.label) badge.setAttribute('aria-label', config.label);
        applyBadgeConfig(badge, kind, config, inline);
        badge.classList.toggle(prefix+'--details', inline);
        for (const other of badgeKinds) picture.classList.toggle(`qb-cart-${other}-badge-anchor`, !inline && other === kind);
        badgeAnchors.add(picture); liveAnchors.add(picture);
        if (badge.parentElement !== picture || (inline && picture.lastElementChild !== badge)) picture.appendChild(badge);
      }
      for (const picture of badgeAnchors) {
        if (liveAnchors.has(picture)) continue;
        for (const kind of badgeKinds) picture.classList.remove(`qb-cart-${kind}-badge-anchor`);
        badgeAnchors.delete(picture);
      }
      if (liveAnchors.size && !host.document.querySelector('[data-qb-cart-gift-badge-styles]')) {
        const style = host.document.createElement('style'); style.setAttribute('data-qb-cart-gift-badge-styles', '');
        style.textContent = badgeKinds.map(kind => {
          const cls = `.qb-cart-${kind}-badge`, token = `--qb-cart-${kind}-badge-`;
          return `
:where(${cls}-anchor) { position: relative; }
${cls} { position: absolute; top: 0; left: 0; z-index: 1; display: inline-flex; max-width: 100%; box-sizing: border-box; pointer-events: none; }
${cls}--details { position: static; width: fit-content; ${kind === 'gift' ? '' : 'margin-top: 6px; '}z-index: auto; }
${cls}__text { display: inline-flex; align-items: center; justify-content: center; flex-wrap: wrap; max-width: 100%; box-sizing: border-box; gap: 3px; padding: 3px 6px; border-radius: var(${token}radius, 4px); background: var(${token}background, ${badgeDefaults[kind].background}); color: var(${token}color, #fff); font-family: inherit; font-size: var(${token}font-size, 11px); font-weight: 600; line-height: 1.2; white-space: nowrap; text-align: left; }
${cls}__label { white-space: normal; overflow-wrap: anywhere; min-width: 0; }
${cls}__label[hidden], ${cls}__icon[hidden] { display: none; }
${cls}__icon { flex: none; color: inherit; font-size: var(${token}icon-size, ${badgeDefaults[kind].iconSize}px); }
`;
        }).join('');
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
    if (removed.length) await refresh(cart, removed);
    const registry = await readBadgeDiscountIds(cart);
    if (version !== generation || activeWrites) return;
    badgeDiscountIds = registry.ids; remember(cart);
    let metadataChanged = false;
    for (const candidate of sourceUpdates(cart, registry.sources)) {
      if (version !== generation || activeWrites) break;
      const fresh = await read();
      const update = sourceUpdates(fresh, registry.sources).find(p => p.id === candidate.id && p.groupId === candidate.groupId);
      if (!update || version !== generation || activeWrites) continue;
      try {
        const updated = await request('/cart/update', {method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(update)});
        if (version === generation && !activeWrites && completeCart(updated)) {
          const confirmed = updated.items.some(row => (row.variant_id ?? row.id) === update.id && Array.isArray(row.properties) && row.properties.length === update.properties.length && update.properties.every(wanted => row.properties.some(actual => actual.name === wanted.name && actual.value === wanted.value && actual.type === wanted.type && (actual.roleVisibility || (actual.show ? 'all' : 'none')) === (wanted.roleVisibility || (wanted.show ? 'all' : 'none')) && JSON.stringify(actual.urls || []) === JSON.stringify(wanted.urls || []))));
          metadataChanged = metadataChanged || confirmed;cart=updated;remember(cart);
        }
      } catch (_) { /* No blind retry of uncertain metadata writes. */ }
    }
    if (metadataChanged && version === generation && !activeWrites && (drawerOpen || !!host.document.querySelector('cart-drawer.active') || /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?cart\/?(?:[?#]|$)/i.test(new URL(host.location.href).pathname))) await refresh(cart, []);
  }
  function bindTheme() {
    if (themeBound || typeof host.themeEventCenter?.addListener !== 'function') return;
    themeBound = true;
    host.themeEventCenter.addListener('cart:opened', () => { drawerOpen = true; schedule(); });
    host.themeEventCenter.addListener('cart:closed', () => { drawerOpen = false; });
    host.themeEventCenter.addListener('variant:added', schedule);
  }
  async function refreshLegacySections(cart) {
    const doc = host.document, targets = [], seen = new Set();
    let recognized = false;
    for (const component of doc.querySelectorAll('cart-drawer-items, cart-items, cart-drawer-entry, cart-drawer')) {
      if (typeof component.getSectionsToRender !== 'function') continue;
      recognized = true;
      let sections;
      try { sections = component.getSectionsToRender(); } catch (_) { continue; }
      if (!Array.isArray(sections)) continue;
      for (const section of sections) {
        const id = section?.section || section?.id;
        if (!text(id)) continue;
        const selectors = section.selectors || [section.selector];
        if (!Array.isArray(selectors)) continue;
        for (const option of selectors.filter(Boolean)) {
          const selector = typeof option === 'string' ? option : option.selector;
          if (!text(selector)) continue;
          const root = doc.getElementById(section.id), target = root?.querySelector(selector) || (root?.matches(selector) ? root : doc.querySelector(selector));
          if (!target || seen.has(target)) continue;
          seen.add(target); targets.push({id,selector,target,outer:option.outer === true});
        }
      }
    }
    // Known OS2.1 themes must never navigate just because an adapter is not ready.
    if (!targets.length) return recognized || !!doc.querySelector('[data-qb-cart-shop-id]');
    const version = generation;
    if (activeWrites || typeof host.DOMParser !== 'function') return true;
    try {
      const url = new URL(host.location.href); url.searchParams.delete('section_id');
      url.searchParams.set('sections', [...new Set(targets.map(t => t.id))].join(','));
      const rendered = await request(url.pathname + url.search, {credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
      if (version !== generation || activeWrites) return true;
      const replacements = [];
      for (const entry of targets) {
        if (!entry.target.isConnected || typeof rendered?.[entry.id] !== 'string') return true;
        const parsed = new host.DOMParser().parseFromString(rendered[entry.id], 'text/html').querySelector(entry.selector);
        if (!parsed) return true;
        replacements.push({...entry,html:entry.outer ? parsed.outerHTML : parsed.innerHTML});
      }
      // Validate every requested fragment before replacing any of the live cart.
      for (const entry of replacements) {
        if (entry.outer) entry.target.outerHTML = entry.html;
        else entry.target.innerHTML = entry.html;
      }
      const count = Number.isInteger(cart.item_count) ? cart.item_count : cart.items.reduce((sum, line) => sum + line.quantity, 0);
      const empty = count === 0;
      for (const component of doc.querySelectorAll('cart-items, cart-drawer-items')) if (typeof component.currentItemCount === 'number') component.currentItemCount = count;
      for (const node of doc.querySelectorAll('cart-items, #main-cart-footer, .cart-drawer__inner-wrapper, .cart-fixed-checkout')) node.classList.toggle('cart-empty',empty);
      host.Shopline?.AdditionalButton?.init?.();
      renderGiftBadges();
    } catch (_) { /* Keep the current drawer if section rendering fails; never force navigation. */ }
    return true;
  }
  async function refresh(cart, removed) {
    try {
      const event = new host.CustomEvent('quantity-breaks:cart-cleaned', {cancelable:true, detail:{cart, removed}});
      if (!host.document.dispatchEvent(event)) return;
      // Refresh an already-open OS3 drawer without manufacturing add events.
      if (drawerOpen && host.themeEventCenter?.dispatch && typeof host.ThemeEvent === 'function') {
        host.themeEventCenter.dispatch(new host.ThemeEvent('cart:open', {detail:{refresh:true}}));
        return;
      }
      if (await refreshLegacySections(cart)) return;
      // Older unknown integrations can still use full navigation as a fallback.
      // A theme integration can handle the cancelable event to render in place.
      host.location.reload();
    } catch (_) { /* A theme UI failure must not turn confirmed deletion into a retry. */ }
  }
  if (!host.document || !rawFetch) return;
  for (const name of ['click', 'input', 'change']) host.document.addEventListener(name, guardGiftQuantity, true);
  if (typeof host.MutationObserver === 'function') {
    const observer = new host.MutationObserver(records => {
      const configSelector = badgeConfigSelector;
      if (!badgeCart || badgeTimer || !records.some(record =>
        record.target.matches?.(configSelector) || record.target.closest?.('.cart-item') || [...record.addedNodes, ...record.removedNodes].some(node =>
          node.matches?.('.cart-item, ' + configSelector) || node.querySelector?.('.cart-item, ' + configSelector)))) return;
      badgeTimer = setTimeout(() => { badgeTimer = null; renderGiftBadges(); }, 0);
    });
    observer.observe(host.document.documentElement || host.document, {childList:true, subtree:true, attributes:true, attributeFilter:['data-key', 'disabled', 'max', 'style', 'data-enabled', 'data-show-text', 'data-show-icon', 'data-label', 'data-position', 'data-font-size', 'data-icon-size', 'data-radius']});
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
