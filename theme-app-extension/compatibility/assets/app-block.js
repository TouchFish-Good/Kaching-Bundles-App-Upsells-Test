(function (scope) {
  'use strict';

  // A product template can contain several blocks using the same script.
  if (scope.QuantityBreaksTestTheme?.start) {
    scope.QuantityBreaksTestTheme.start();
    return;
  }

  const APP_ORIGIN = 'https://app-test.vswwy.cn';

  function resolveVariant(variants, options) {
    const names = Object.keys(options);
    return variants.find((variant) => Object.keys(variant.options).length === names.length &&
      names.every((name) => variant.options[name] === options[name])) || null;
  }

  function visibleSelections(selections, quantity) {
    return selections.slice(0, Math.max(0, quantity));
  }

  function isSellableVariant(variant) {
    return variant.available === true;
  }

  function validateSelections(selections, variants) {
    if (!Array.isArray(selections) || selections.length === 0) return { reason: 'empty' };
    const catalog = new Map(variants.map((variant) => [String(variant.id), variant]));
    const counts = new Map();
    for (const id of selections) {
      const variant = catalog.get(String(id));
      if (!variant) return { reason: 'invalid_variant' };
      if (!isSellableVariant(variant)) return { reason: 'unavailable', id: String(id) };
      const count = (counts.get(variant) || 0) + 1;
      if (count > variant.suggestedUnits) return { reason: 'unavailable', id: String(id), insufficient: true };
      counts.set(variant, count);
    }
    return { reason: null };
  }

  function buildCartItems(selections, variants, badgeContext) {
    const validation = validateSelections(selections, variants);
    if (validation.reason) throw new Error(validation.reason);
    const quantities = new Map();
    for (const id of selections) quantities.set(String(id), (quantities.get(String(id)) || 0) + 1);
    const badge = badgeContext && offerId(badgeContext.campaignId) && offerId(badgeContext.productId)
      ? [{name:'_quantity_breaks_badge', value:JSON.stringify({version:1, campaignId:badgeContext.campaignId, productId:badgeContext.productId}), type:'text', roleVisibility:'none'}] : null;
    const discountSource = discountSourceProperty(badgeContext);
    if (discountSource && badge) badge.push(discountSource);
    return Array.from(quantities, ([id, quantity]) => ({ id, quantity, ...(badge ? {properties:badge} : {}) }));
  }

  function cartQuantities(cart) {
    if (!cart || !Array.isArray(cart.items)) return null;
    const quantities = new Map();
    for (const line of cart.items) {
      const id = line.variant_id || line.id;
      if (!id || !Number.isInteger(line.quantity) || line.quantity < 0) return null;
      quantities.set(String(id), (quantities.get(String(id)) || 0) + line.quantity);
    }
    return quantities;
  }

  function cartStockRejected(response, body) {
    return (!response.ok || !Array.isArray(body?.items)) && [body?.message, body?.description].some(message =>
      typeof message === 'string' && /^(?:out of stock|stock not enough)[.!]?$/i.test(message.trim()));
  }

  async function addBundle(selections, variants, fetcher, cartReader, badgeContext, beforeWrite) {
    const validation = validateSelections(selections, variants);
    if (validation.reason) return { status: 'invalid', reason: validation.reason, id: validation.id };
    const items = buildCartItems(selections, variants, badgeContext);
    const readCart = cartReader || (async signal => {
      const response = await fetcher('/api/carts/ajax-cart', {
        method: 'GET',
        ...(signal ? { signal } : {}),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
      });
      if (!response.ok) return null;
      return response.json();
    });
    async function snapshot() {
      try { return cartQuantities(await boundedCartRequest(readCart)); } catch (_) { return null; }
    }
    const before = await snapshot();
    if (beforeWrite && !await beforeWrite()) return {status:'cancelled'};
    async function confirmUncertain() {
      let cart = null;
      try { cart = await boundedCartRequest(readCart); } catch (_) { /* A failed read cannot confirm a write. */ }
      const after = cartQuantities(cart);
      if (!before || !after) return { status: 'uncertain', resolve: confirmUncertain };
      const confirmed = items.every(({ id, quantity }) =>
        (after.get(id) || 0) - (before.get(id) || 0) >= quantity);
      return confirmed ? { status: 'added', cartResponse: cart } : { status: 'uncertain', resolve: confirmUncertain };
    }
    try {
      const { response, body } = await boundedCartRequest(async signal => {
        const response = await fetcher('/cart/add', {
          method: 'POST',
          ...(signal ? { signal } : {}),
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ items }),
        });
        let body = null;
        try { body = await response.json(); } catch (_) { /* Confirm unreadable results from the cart. */ }
        return { response, body };
      });
      if (cartStockRejected(response, body)) return { status: 'invalid', reason: 'unavailable', httpStatus: response.status };
      if (response.status >= 500 || response.status === 408) return confirmUncertain();
      if (!response.ok) return { status: 'failed', httpStatus: response.status };
      const returned = Array.isArray(body?.items) ? body.items : [];
      const complete = items.every((item) => returned.some((line) =>
        String(line.id) === item.id && Number(line.quantity) >= item.quantity));
      return complete ? { status: 'added', cartResponse: body } : confirmUncertain();
    } catch (_) {
      // A network failure may happen after the cart was updated; do not silently retry.
      return confirmUncertain();
    }
  }

  // Both theme versions project inventory_management into data-inventory-tracker.
  // It may be a boolean or a management service name. Untracked SKUs can
  // report zero, so availability still comes exclusively from available.
  function unitLimit(data) {
    const management = (data.inventoryTracker || '').trim().toLowerCase();
    const policy = (data.inventoryPolicy || '').trim().toLowerCase();
    if (policy !== 'deny' || ['', 'false', '0', 'none', 'null'].includes(management)) return Infinity;
    const units = Number(data.inventoryQuantity);
    return Number.isSafeInteger(units) && units > 0 ? units : Infinity;
  }

  function readCatalog(block) {
    const optionNames = Array.from(block.querySelectorAll('[data-product-option]'), (node) => node.dataset.productOption).filter(Boolean);
    const variants = Array.from(block.querySelectorAll('[data-variant-id]'), (node) => {
      const options = {};
      optionNames.forEach((name, index) => { options[name] = node.dataset[`option${index + 1}`] || ''; });
      return {
        id: node.dataset.variantId,
        title: node.dataset.variantTitle || block.dataset.productTitle || 'Product',
        options,
        available: node.dataset.available === 'true',
        suggestedUnits: unitLimit(node.dataset),
        // SLine prices use hundredths even for JPY; the pricing helpers take major units.
        price: Number(node.dataset.price?.trim() || NaN) / (block.dataset.themeVersion === '2.1' ? 10 ** currencyFractionDigits(block.dataset.currency || block.dataset.shopCurrency) : 100),
        compareAtPrice: node.dataset.compareAtPrice === '' || node.dataset.compareAtPrice == null ? null : Number(node.dataset.compareAtPrice) / (block.dataset.themeVersion === '2.1' ? 10 ** currencyFractionDigits(block.dataset.currency || block.dataset.shopCurrency) : 100),
        image: node.dataset.image || '',
      };
    }).filter((variant) => variant.id && Number.isFinite(variant.price) && variant.price >= 0);
    const imagesByValue = new Map();
    const failedImages = new Set();
    for (const variant of variants) {
      const value = variant.options[optionNames[0]];
      if (!value || !variant.image.trim()) continue;
      if (!imagesByValue.has(value)) imagesByValue.set(value, new Set());
      imagesByValue.get(value).add(variant.image.trim());
    }
    const media = block.querySelector('[data-product-media-image]')?.dataset.productMediaImage;
    return { optionNames, variants, imagesByValue, failedImages, media };
  }

  function readCollections(block) {
    const metadata = block.querySelector('[data-product-collections]');
    if (!metadata) return null; // Old extension versions continue to use GET.
    const countText = metadata.dataset.collectionCount || '';
    const pagesText = metadata.dataset.collectionPages || '';
    const ids = Array.from(metadata.querySelectorAll('[data-collection-id]'), (node) => node.dataset.collectionId);
    const count = /^\d{1,7}$/.test(countText) ? Number(countText) : -1;
    const pages = /^\d{1,4}$/.test(pagesText) ? Number(pagesText) : -1;
    const complete = count >= 0 && count <= 1000 && pages >= 0 && pages <= 10 &&
      (count === 0 ? pages <= 1 : pages === Math.ceil(count / 100)) &&
      ids.length === count && new Set(ids).size === count && ids.every((id) => /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id || ''));
    return { complete, count: Math.max(0, count), ids: complete ? ids : [] };
  }

  function element(document, tag, className, label) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (label !== undefined) node.textContent = label;
    return node;
  }

  // The scratch surface is an original canvas interaction. It intentionally
  // does not reuse Shopify/Kaching markup or implementation details.
  function createScratchReveal(document, style, title, hint, revealedTitle, onReveal, tierCount, underlyingNodes = []) {
    const resolved = style || {};
    const wrapper = element(document, 'div', 'qb-scratch-reveal');
    wrapper.style.setProperty('--qb-scratch-bg', resolved.backgroundColor || '#d9b765');
    wrapper.style.setProperty('--qb-scratch-text', resolved.textColor || '#4f3a12');
    wrapper.style.setProperty('--qb-scratch-radius', `${Number(resolved.radiusPx) >= 0 ? Number(resolved.radiusPx) : 10}px`);
    wrapper.style.setProperty('--qb-scratch-size', `${Number(resolved.fontSize) > 0 ? Number(resolved.fontSize) : 14}px`);
    wrapper.style.setProperty('--qb-scratch-weight', String(Number(resolved.fontWeight) >= 100 ? Number(resolved.fontWeight) : 700));
    wrapper.style.setProperty('--qb-scratch-confetti-height', '140px');
    const canvas = document.createElement('canvas');
    canvas.className = 'qb-scratch-canvas';
    canvas.setAttribute('role', 'button');
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('aria-label', title || 'Scratch more special offers');
    const hintNode = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    hintNode.setAttribute('viewBox', '0 0 361 163');
    hintNode.setAttribute('fill', 'none');
    hintNode.setAttribute('aria-hidden', 'true');
    hintNode.className.baseVal = 'qb-scratch-hint';
    const hintPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    hintPath.setAttribute('d', 'M16 98C38 38 67 37 88 91C110 148 136 139 145 83C153 35 177 23 194 70C211 118 235 131 251 84C267 37 291 30 307 76C319 108 334 116 345 78');
    hintPath.setAttribute('pathLength', '1');
    hintPath.setAttribute('stroke-dasharray', '1');
    hintPath.setAttribute('stroke-dashoffset', '1');
    hintPath.setAttribute('stroke', 'currentColor');
    hintPath.setAttribute('stroke-opacity', '0.42');
    hintPath.setAttribute('stroke-width', '8');
    hintPath.setAttribute('stroke-linecap', 'round');
    hintPath.setAttribute('stroke-linejoin', 'round');
    const trailAnimation = document.createElementNS('http://www.w3.org/2000/svg', 'animate');
    trailAnimation.setAttribute('attributeName', 'stroke-dashoffset');
    trailAnimation.setAttribute('values', '1;0;0;1');
    trailAnimation.setAttribute('keyTimes', '0;0.72;0.84;1');
    trailAnimation.setAttribute('dur', '2.8s');
    trailAnimation.setAttribute('repeatCount', 'indefinite');
    hintPath.appendChild(trailAnimation);
    const brush = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    brush.setAttribute('r', '5');
    brush.setAttribute('fill', 'currentColor');
    const motion = document.createElementNS('http://www.w3.org/2000/svg', 'animateMotion');
    motion.setAttribute('dur', '2.4s');
    motion.setAttribute('repeatCount', 'indefinite');
    motion.setAttribute('path', 'M16 98C38 38 67 37 88 91C110 148 136 139 145 83C153 35 177 23 194 70C211 118 235 131 251 84C267 37 291 30 307 76C319 108 334 116 345 78');
    brush.appendChild(motion);
    hintNode.append(hintPath, brush);
    const titleNode = element(document, 'div', 'qb-scratch-title', title || 'Scratch more special offers');
    const revealedNode = element(document, 'span', 'qb-scratch-revealed-copy', revealedTitle || title || 'Offer revealed');
    const confetti = element(document, 'div', 'qb-scratch-confetti');
    confetti.setAttribute('aria-hidden', 'true');
    ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#a855f7'].forEach((color, colorIndex) => {
      for (let index = colorIndex; index < 26; index += 5) {
        const piece = element(document, 'i');
        piece.style.setProperty('--confetti-x', `${(index * 37) % 100}%`);
        piece.style.setProperty('--confetti-delay', `${(index % 7) * 35}ms`);
        piece.style.setProperty('--confetti-rotate', `${(index * 53) % 360}deg`);
        piece.style.setProperty('--confetti-color', color);
        confetti.append(piece);
      }
    });
    confetti.hidden = true;
    revealedNode.hidden = true;
    const underlying = element(document, 'div', 'qb-scratch-underlying');
    underlyingNodes.forEach(node => underlying.append(node));
    wrapper.append(underlying, canvas, hintNode, titleNode, revealedNode, confetti);
    let revealed = false;
    let revealTimer;
    let scratching = false;
    let scratchMoved = false;
    let suppressClick = false;
    let lastPoint = null;
    let fallbackNotified = false;
    const draw = () => {
      if (!canvas.isConnected) return;
      const width = Math.max(1, wrapper.clientWidth || 375);
      const height = Math.max(1, wrapper.clientHeight);
      const ratio = Math.max(1, Math.min(3, scope.devicePixelRatio || 1));
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      canvas.setAttribute('width', String(Math.round(width * ratio))); canvas.setAttribute('height', String(Math.round(height * ratio)));
      canvas.style.height = `${height}px`;
      const context = canvas.getContext('2d');
      if (!context) {
        if (!fallbackNotified) { fallbackNotified = true; onReveal(); }
        return;
      }
      fallbackNotified = false;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.fillStyle = resolved.backgroundColor || '#d9b765';
      context.fillRect(0, 0, width, height);
      context.fillStyle = 'rgba(255,255,255,.08)';
      context.fillRect(0, 0, width, height);
    };
    const celebrateAndReveal = (immediate = false) => {
      confetti.hidden = false;
      const finish = () => { revealedNode.hidden = true; onReveal(); };
      if (immediate) finish(); else revealTimer = setTimeout(finish, 850);
    };
    const eraseAt = (x, y) => {
      let context;
      try { context = canvas.getContext('2d'); } catch { context = null; }
      if (!context) return;
      context.save(); context.globalCompositeOperation = 'destination-out';
      const brush = context.createRadialGradient(x, y, 0, x, y, 28);
      brush.addColorStop(0, 'rgba(0,0,0,1)');
      brush.addColorStop(.72, 'rgba(0,0,0,.92)');
      brush.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = brush;
      context.beginPath(); context.arc(x, y, 28, 0, Math.PI * 2); context.fill(); context.restore();
    };
    const eraseBetween = (x, y) => {
      if (!lastPoint) { eraseAt(x, y); lastPoint = { x, y }; return; }
      const distance = Math.hypot(x - lastPoint.x, y - lastPoint.y);
      const steps = Math.max(1, Math.ceil(distance / 10));
      for (let step = 1; step <= steps; step += 1) {
        const progress = step / steps;
        eraseAt(lastPoint.x + (x - lastPoint.x) * progress, lastPoint.y + (y - lastPoint.y) * progress);
      }
      lastPoint = { x, y };
    };
    const scratchCoverage = () => {
      let context;
      try { context = canvas.getContext('2d'); } catch { context = null; }
      if (!context || canvas.width < 1 || canvas.height < 1) return 0;
      try {
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        const step = Math.max(8, Math.floor(Math.min(canvas.width, canvas.height) / 36));
        let sampled = 0;
        let transparent = 0;
        for (let y = 0; y < canvas.height; y += step) {
          for (let x = 0; x < canvas.width; x += step) {
            sampled += 1;
            if (pixels[(y * canvas.width + x) * 4 + 3] < 8) transparent += 1;
          }
        }
        return sampled ? transparent / sampled : 0;
      } catch { return 0; }
    };
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      wrapper.dataset.revealing = 'true';
      let context;
      try { context = canvas.getContext('2d'); } catch { context = null; }
      const width = canvas.clientWidth || wrapper.clientWidth || 375;
      const height = canvas.clientHeight || wrapper.clientHeight || 220;
      if (!context || typeof scope.requestAnimationFrame !== 'function') { celebrateAndReveal(true); return; }
      let frame = 0;
      const erase = () => {
        context.save(); context.globalCompositeOperation = 'destination-out';
        for (let index = 0; index < 18; index += 1) { context.beginPath(); context.arc(Math.random() * width, Math.random() * height, 24 + Math.random() * 34, 0, Math.PI * 2); context.fill(); }
        context.restore();
        frame += 1;
        if (frame < 8) scope.requestAnimationFrame(erase); else celebrateAndReveal();
      };
      scope.requestAnimationFrame(erase);
    };
    canvas.addEventListener('pointerdown', event => {
      if (revealed) return;
      scratching = true;
      scratchMoved = false;
      suppressClick = false;
      canvas.setPointerCapture?.(event.pointerId);
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      lastPoint = { x, y };
      eraseAt(x, y);
    });
    canvas.addEventListener('pointermove', event => {
      if (!scratching || !event.buttons || revealed) return;
      scratchMoved = true;
      const rect = canvas.getBoundingClientRect();
      eraseBetween(event.clientX - rect.left, event.clientY - rect.top);
      if (scratchCoverage() >= 0.6) reveal();
    });
    const endScratch = event => {
      const shouldFinish = scratchMoved && !revealed;
      scratching = false;
      lastPoint = null;
      suppressClick = scratchMoved;
      try { canvas.releasePointerCapture?.(event.pointerId); } catch (_) { /* pointer capture may already be released */ }
      if (shouldFinish) reveal();
      setTimeout(() => { suppressClick = false; }, 0);
    };
    canvas.addEventListener('pointerup', endScratch);
    canvas.addEventListener('pointercancel', endScratch);
    canvas.addEventListener('click', () => {
      if (suppressClick || scratchMoved) { scratchMoved = false; return; }
      reveal();
    });
    canvas.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); reveal(); } });
    draw();
    const Observer = typeof scope.ResizeObserver === 'function' ? scope.ResizeObserver : null;
    const observer = Observer ? new Observer(draw) : null;
    observer?.observe(wrapper);
    wrapper.__qbScratchCleanup = () => { observer?.disconnect(); if (revealTimer !== undefined) clearTimeout(revealTimer); };
    return wrapper;
  }

  function money(value, currency, locale) {
    if (!currency) return '…';
    try { return new Intl.NumberFormat(locale || 'en', { style: 'currency', currency }).format(value); }
    catch (_) { return `${currency} ${value.toFixed(2)}`; }
  }

  function currencyFractionDigits(currency) {
    try { return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits; }
    catch (_) { return 2; }
  }

  function moneyMinor(value, currency, locale) {
    return money(value / (10 ** currencyFractionDigits(currency)), currency, locale);
  }

  function normalizeLocale(value) {
    const lower = String(value || 'en').toLowerCase();
    if (lower === 'zh-cn' || lower === 'zh-sg' || lower === 'zh-hans-cn') return 'zh-Hans';
    if (lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-mo' || lower === 'zh-hant-tw') return 'zh-Hant';
    if (lower === 'pt-br') return 'pt-BR';
    if (lower === 'pt-pt') return 'pt-PT';
    return value || 'en';
  }

  function normalizePriceMinor(value, currency) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? Math.round(number * (10 ** currencyFractionDigits(currency))) : 0;
  }

  const widgetDefaults = {
    layout: 'stacked', badgePosition: 'corner', showTierSavingsBadge: false,
    card: { radiusPx: 9, gapPx: 8, tierSavingsBadgeRadiusPx: 50 },
    colors: {
      card: '#F7F7F7', selected: '#FFFFFF', cardBorder: '#D4D4D4', border: '#171717', sectionTitle: '#171717',
      title: '#171717', subtitle: '#555555', price: '#171717', comparePrice: '#666666', badgeBackground: '#171717', badgeText: '#FFFFFF',
      variantTitle: '#626262', variantValue: '#262626', variantPrice: '#6D6D6D', variantOriginalPrice: '#8A8A8A', slotNumber: '#262626', variantBorder: '#C6C6C6', variantBackground: '#FFFFFF', status: '#52615C',
      variantSelectedBorder: '#171717', variantSelectedBackground: '#FFFFFF', variantSelectedText: '#171717', addButtonBackground: '#171717',
      addButtonText: '#FFFFFF', addButtonBorder: '#171717', savingsLabel: '#A13D29', savingsPrice: '#A13D29', cartLine: '#52615C',
      summaryLabel: '#666666', summaryAmount: '#171717', tierSavingsBadgeText: '#FFFFFF', tierSavingsBadgeBackground: '#171717',
    },
    typography: {
      bodyPx: 14, sectionTitle: { sizePx: 14, weight: 700 }, title: { sizePx: 14, weight: 700 }, subtitle: { sizePx: 12, weight: 400 },
      price: { sizePx: 14, weight: 700 }, comparePrice: { sizePx: 11, weight: 600 }, badge: { sizePx: 12, weight: 600 }, addButton: { sizePx: 14, weight: 700 },
      variantTitle: { sizePx: 11, weight: 700 }, variantValue: { sizePx: 12, weight: 700 }, variantPrice: { sizePx: 11, weight: 700 }, variantOriginalPrice: { sizePx: 11, weight: 600 }, slotNumber: { sizePx: 11, weight: 800 },
      savingsLabel: { sizePx: 11, weight: 400 }, savingsPrice: { sizePx: 11, weight: 700 }, cartLine: { sizePx: 11, weight: 400 }, summaryLabel: { sizePx: 11, weight: 400 }, summaryAmount: { sizePx: 11, weight: 700 }, checkoutNote: { sizePx: 10, weight: 400 }, status: { sizePx: 12, weight: 400 }, tierSavingsBadge: { sizePx: 12, weight: 600 },
    },
    variants: { imageSizePx: 48, imageRadiusPx: 6 },
  };

  function mergeWidgetConfig(raw, inherited = widgetDefaults) {
    const value = raw && typeof raw === 'object' ? raw : {};
    const base = inherited && typeof inherited === 'object' ? inherited : widgetDefaults;
    const merged = {
      ...base, ...value,
      card: { ...widgetDefaults.card, ...(base.card || {}), ...(value.card || {}) },
      colors: { ...widgetDefaults.colors, ...(base.colors || {}), ...(value.colors || {}) },
      typography: Object.fromEntries(Object.entries(widgetDefaults.typography).map(([key, fallback]) => [
        key, fallback && typeof fallback === 'object' ? { ...fallback, ...(value.typography?.[key] || {}) } : value.typography?.[key] ?? fallback,
      ])),
      variants: { ...widgetDefaults.variants, ...(base.variants || {}), ...(value.variants || {}) },
    };
    for (const [key, fallback] of Object.entries(widgetDefaults.typography)) {
      if (fallback && typeof fallback === 'object') merged.typography[key] = { ...fallback, ...(base.typography?.[key] || {}), ...(value.typography?.[key] || {}) };
      else merged.typography[key] = value.typography?.[key] ?? base.typography?.[key] ?? fallback;
    }
    return merged;
  }

  function widgetTokenEntries(raw) {
    const config = mergeWidgetConfig(raw);
    const columns = config.layout === 'horizontal' ? 3 : config.layout === 'grid' ? 2 : 1;
    const colors = Object.entries(config.colors).map(([key, value]) => [
      ({ card: 'card', selected: 'selected', cardBorder: 'card-border', border: 'border', sectionTitle: 'heading-color', title: 'tier-title-color',
        subtitle: 'tier-subtitle-color', price: 'tier-price-color', comparePrice: 'compare-price', badgeBackground: 'badge-bg', badgeText: 'badge-text',
        variantTitle: 'variant-title', variantValue: 'variant-value', variantPrice: 'variant-price', variantOriginalPrice: 'variant-original-price', slotNumber: 'slot-number', variantBorder: 'variant-border', variantBackground: 'variant-background', status: 'status',
        variantSelectedBorder: 'variant-selected-border', variantSelectedBackground: 'variant-selected-background', variantSelectedText: 'variant-selected-text',
        addButtonBackground: 'button-bg', addButtonText: 'button-text', addButtonBorder: 'button-border', savingsLabel: 'savings-label', savingsPrice: 'savings-price',
        cartLine: 'cart-line', summaryLabel: 'summary-label', summaryAmount: 'summary-amount',
        tierSavingsBadgeText: 'tier-savings-badge-text', tierSavingsBadgeBackground: 'tier-savings-badge-background' })[key], value,
    ]);
    const typography = [['body-size', `${config.typography.bodyPx}px`]];
    const typographyMap = {
      sectionTitle: 'heading', title: 'tier-title', subtitle: 'tier-subtitle', price: 'tier-price', comparePrice: 'compare-price', badge: 'badge', addButton: 'add',
      variantTitle: 'variant-title', variantValue: 'variant-value', variantPrice: 'variant-price', variantOriginalPrice: 'variant-original-price', slotNumber: 'slot-number', savingsLabel: 'savings-label', savingsPrice: 'savings-price', cartLine: 'cart-line',
      summaryLabel: 'summary-label', summaryAmount: 'summary-amount', checkoutNote: 'checkout-note', status: 'status', tierSavingsBadge: 'tier-savings-badge',
    };
    for (const [key, name] of Object.entries(typographyMap)) {
      typography.push([`${name}-size`, `${config.typography[key].sizePx}px`], [`${name}-weight`, String(config.typography[key].weight)]);
    }
    return [
      ['card-gap', `${config.card.gapPx}px`], ['card-radius', `${config.card.radiusPx}px`], ['tier-savings-badge-radius', `${config.card.tierSavingsBadgeRadiusPx}px`], ['image-size', `${config.variants.imageSizePx}px`],
      ['image-radius', `${config.variants.imageRadiusPx}px`], ['tier-columns', String(columns)], ['list-border-color', config.layout === 'list' ? 'transparent' : config.colors.cardBorder],
      ['compare-price-display', config.showOriginalAndDiscountedPrice === false ? 'none' : 'block'],
      ['cart-details-display', config.showCartVariantDetails === false ? 'none' : 'contents'],
      ['price-summary-display', config.showPriceSummary === false ? 'none' : 'flex'],
      ['badge-position', config.badgePosition || 'corner'], ['badge-offset-x', '12px'], ['badge-offset-y', '0px'],
      ...colors, ...typography,
    ];
  }

  function applyWidgetTokens(block, desktop, mobile) {
    for (const [name, value] of widgetTokenEntries(desktop)) block.style.setProperty(`--qb-desktop-${name}`, String(value));
    for (const [name, value] of widgetTokenEntries(mobile || desktop)) block.style.setProperty(`--qb-mobile-${name}`, String(value));
  }

  function allocateBundleTotal(values, target) {
    const total = values.reduce((sum, value) => sum + value, 0);
    if (!total) return values.map(() => 0);
    if (!safeAmount(target)) return values.map(() => NaN);
    const allocated = values.map(value => Number(BigInt(target) * BigInt(value) / BigInt(total)));
    let remainder = target - allocated.reduce((sum, value) => sum + value, 0);
    for (let index = 0; remainder > 0 && values.length > 0; index = (index + 1) % values.length) {
      if (values[index] > 0) { allocated[index] += 1; remainder -= 1; }
    }
    return allocated;
  }

  function calculateDisplayPricing(tier, selections, variants, marketOverride, currency) {
    const catalog = new Map(variants.map((variant) => [String(variant.id), variant]));
    const chosen = selections.map((id) => catalog.get(String(id))).filter(Boolean);
    if (chosen.length !== selections.length) return null;
    const prices = chosen.map((variant) => normalizePriceMinor(variant.price, currency));
    if(!prices.every(safeAmount))return null;
    const originalMinor = prices.reduce((sum, price) => sum + price, 0);
    if(!safeAmount(originalMinor))return null;
    const mode = tier.discountType || 'none';
    const configuredValue = marketOverride?.mode === 'specified_amount' ? Number(marketOverride.amountMinor) : Number(tier.discountValue || 0);
    let lineDiscountedMinor;
    if (mode === 'percentage') lineDiscountedMinor = prices.map((price) => price - Number((BigInt(price) * BigInt(configuredValue) + 5000n) / 10000n));
    else if (mode === 'fixed_amount') lineDiscountedMinor = prices.map((price) => Math.max(0, price - configuredValue));
    else if (mode === 'fixed_price') lineDiscountedMinor = prices.map((price) => Math.min(price, configuredValue));
    else if (mode === 'bundle_fixed_amount') lineDiscountedMinor = allocateBundleTotal(prices, Math.max(0, originalMinor - configuredValue));
    else if (mode === 'bundle_fixed_price') lineDiscountedMinor = allocateBundleTotal(prices, Math.min(originalMinor, configuredValue));
    else lineDiscountedMinor = [...prices];
    const discountedMinor = lineDiscountedMinor.reduce((sum, value) => sum + value, 0);
    if(!lineDiscountedMinor.every(safeAmount) || !safeAmount(discountedMinor))return null;
    return { originalMinor, discountedMinor, savingsMinor: Math.max(0, originalMinor - discountedMinor), lineDiscountedMinor };
  }

  function calculateSummary(tier, selections, variants, marketOverride, currency) {
    const pricing = calculateDisplayPricing(tier, selections, variants, marketOverride, currency);
    if (!pricing) return null;
    return {
      original: pricing.originalMinor, catalogTotal: pricing.originalMinor, discounted: pricing.discountedMinor, savings: pricing.savingsMinor,
      lineDiscountedMinor: pricing.lineDiscountedMinor,
    };
  }

  function discountTotal(tier, selections, variants, currency, shopCurrency, marketOverride) {
    const summary = calculateSummary(tier, selections, variants, marketOverride, currency);
    if (!summary) return null;
    if (marketOverride?.mode === 'specified_amount' && currency !== marketOverride.currencyCode) return { original: summary.original, total: null };
    if (tier.discountType !== 'none' && tier.discountType !== 'percentage' && currency !== shopCurrency && marketOverride?.mode !== 'specified_amount') return { original: summary.original, total: null };
    return { original: summary.original, total: summary.discounted };
  }

  // OS2.1 themes such as Mordern render cart sections through custom elements,
  // rather than listening to the OS3 event bridge. Keep cart writes separate:
  // refreshing a failed section must never add the bundle a second time.
  async function readThemeCartJson(url, fetcher) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timer;
    try {
      return await Promise.race([
        (async () => {
          const response = await fetcher(url, {
            method: 'GET', credentials: 'same-origin', cache: 'no-store',
            headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            ...(controller ? { signal: controller.signal } : {}),
          });
          if (!response.ok) throw new Error('Cart section read failed');
          return response.json();
        })(),
        new Promise((_, reject) => {
          timer = setTimeout(() => { controller?.abort(); reject(new Error('Cart section read timed out')); }, 2500);
        }),
      ]);
    } finally { clearTimeout(timer); }
  }

  function cartLineKeys(items, cart) {
    return items.map(item => {
      // Match exact official property identity for composite lines, or plain
      // legacy rows. Never select older personalized/same-variant gift rows,
      // or guess between multiple indistinguishable rows.
      const plain = line => propertyIdentity(line.properties) === propertyIdentity(item.properties) && propertyIdentity(line.properties) !== null;
      const lines = (Array.isArray(cart?.items) ? cart.items : []).filter(line =>
        String(line.variant_id || line.id) === String(item.id) && typeof line.key === 'string' && line.key && plain(line));
      if (lines.length === 1) return lines[0].key;
      return !lines.length && items.length === 1 && typeof cart?.key === 'string' && plain(cart) ? cart.key : null;
    });
  }
  async function resolveCartLineKeys(items, context, host) {
    let keys = cartLineKeys(items, context.cartResponse);
    if (keys.some(key => !key)) {
      try {
        const fallback = cartLineKeys(items, await readThemeCartJson('/api/carts/ajax-cart', context.fetcher || host.fetch));
        keys = keys.map((key, index) => key || fallback[index]);
      } catch (_) { /* Unknown line identities must not select unrelated cart rows. */ }
    }
    return keys;
  }

  async function refreshLegacyCart(ui, items, context, host) {
    const doc = host.document;
    const fetcher = context.fetcher || host.fetch;
    if (!fetcher || !host.DOMParser || !host.location?.href) return;
    const notification = ui.localName === 'cart-notification';
    const keys = notification ? await resolveCartLineKeys(items, context, host) : [];
    if (notification && (!keys.length || keys.some(key => !key))) return;
    const specs = ui.getSectionsToRender();
    if (!Array.isArray(specs) || !specs.length || specs.some(section => typeof section.id !== 'string')) return;
    const url = new URL(host.location.href);
    url.searchParams.delete('section_id');
    url.searchParams.set('sections', [...new Set(specs.map(section => section.id))].join(','));
    let prepared;
    // Retry reads only. Preflight all sections to avoid partially replacing the
    // cart, or opening its old contents after a null/malformed section response.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const sections = await readThemeCartJson(url.pathname + url.search, fetcher);
        const parsed = new Map(specs.map(section => {
          if (typeof sections?.[section.id] !== 'string') throw new Error('Missing cart section');
          return [section.id, new host.DOMParser().parseFromString(sections[section.id], 'text/html')];
        }));
        if (notification) {
          const product = parsed.get('cart-notification-product');
          const rows = keys.map(key => product?.getElementById(`cart-notification-product-${key}`));
          if (rows.some(row => !row)) throw new Error('Missing added cart line');
          if (rows.length > 1) {
            // The native popup accepts a single key. Group only this bundle's
            // server-rendered rows under that key, retaining the theme's markup.
            const group = product.createElement('div');
            group.style.width = '100%';
            rows.forEach((row, index) => {
              const entry = product.createElement('div');
              entry.style.display = 'flex';
              if (index < rows.length - 1) entry.style.marginBottom = '16px';
              entry.innerHTML = row.innerHTML;
              group.append(entry);
            });
            rows[0].replaceChildren(group);
            sections['cart-notification-product'] = rows[0].outerHTML;
          }
        }
        for (const section of specs) {
          const target = notification ? doc.getElementById(section.id) : section.selector ? doc.querySelector(section.selector) : doc.getElementById(section.id);
          const content = notification && section.id === 'cart-notification-product'
            ? parsed.get(section.id).getElementById(`cart-notification-product-${keys[0]}`)
            : parsed.get(section.id).querySelector(section.selector || '.shopline-section');
          if (!target || !content) throw new Error('Cart section cannot be rendered');
        }
        prepared = { sections, ...(notification ? { key: keys[0] } : {}) };
        break;
      } catch (_) { /* A second read may recover a transient rendering failure. */ }
    }
    if (prepared && ui.isConnected) {
      try { await ui.renderContents(prepared); } catch (_) { /* Never retry a render that may already have opened the cart. */ }
    }
  }

  async function refreshModernNotification(ui, keys, context, host) {
    if (!host.DOMParser || !host.routes?.cartUrl) return false;
    const hasKeys = keys.length > 0 && keys.every(Boolean);
    const bubbles = Array.from(host.document.querySelectorAll('theme-cart-bubble')).filter(element =>
      typeof element.getRenderConfigs === 'function' && typeof element.replaceElement === 'function');
    const instances = [ui, ...bubbles];
    const specs = instances.flatMap(element => element.getRenderConfigs());
    const url = new URL(host.routes.cartUrl, host.location.href);
    if (url.origin !== host.location.origin) return false;
    url.searchParams.set('sections', [...new Set(specs.map(spec => spec.section))].join(','));
    let prepared;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const sections = await readThemeCartJson(url.pathname + url.search, context.fetcher || host.fetch);
        const documents = {};
        for (const spec of specs) {
          if (typeof sections?.[spec.section] !== 'string') throw new Error('Missing cart section');
          documents[spec.section] ||= new host.DOMParser().parseFromString(sections[spec.section], 'text/html');
        }
        for (const element of instances) for (const spec of element.getRenderConfigs()) {
          for (const selector of spec.selectors) {
            if (!element.querySelector(selector) || !documents[spec.section].querySelector(selector)) throw new Error('Missing cart content');
          }
        }
        const rows = Array.from(documents['cart-notification-product']?.querySelectorAll('.cart-item') || []);
        const addedRows = hasKeys ? keys.map(key => rows.find(row => row.dataset.key === key)?.cloneNode(true)) : [];
        if (addedRows.some(row => !row) || !ui.querySelector('.cart-notification__items')) throw new Error('Missing added cart line');
        if (addedRows.length > 1) {
          // The native renderer selects one .cart-item. Give it a detached group
          // containing all the original rows before it emits cart:opened.
          const product = documents['cart-notification-product'];
          const group = product.createElement('div');
          group.className = 'cart-item';
          group.dataset.key = keys[keys.length - 1];
          group.setAttribute('data-qb-cart-group', '');
          group.style.display = 'contents';
          group.append(...addedRows);
          product.body.replaceChildren(group);
        }
        prepared = { documents };
        break;
      } catch (_) { /* Retry only the read, before replacing any live cart content. */ }
    }
    if (!prepared || !ui.isConnected) return false;
    try {
      for (const bubble of bubbles) await bubble.replaceElement(prepared.documents);
      if (!hasKeys) {
        // Counts and totals do not need a line identity. Keep those current,
        // while leaving the unknown items closed rather than guessing a row.
        for (const spec of ui.getRenderConfigs()) for (const selector of spec.selectors) {
          ui.querySelector(selector).innerHTML = prepared.documents[spec.section].querySelector(selector).innerHTML;
        }
        return false;
      }
      // Match the native open -> render -> cart:opened order in the same task.
      // All sections and added rows were validated before opening the popup.
      host.themeEventCenter.dispatch(new host.ThemeEvent('cart:open', { detail: { refresh: false } }));
      await ui.replaceElement(prepared.documents, { lineItemKey: keys[keys.length - 1] });
      return true;
    } catch (_) { return false; } // Never retry a renderer that may have changed DOM.
  }

  async function notifyThemeCartUpdated(items, context = {}, host = scope) {
    // Preserve the public helper signature used by existing themes/tests: (items, host).
    if (host === scope && (context.cart || context.theme || context.document || context.themeEventCenter)) {
      host = context;
      context = {};
    }
    const legacyCart = host.document?.querySelector?.('cart-notification') || host.document?.querySelector?.('cart-drawer-entry');
    const legacyReady = typeof legacyCart?.getSectionsToRender === 'function' && typeof legacyCart?.renderContents === 'function';
    const useLegacy = context.themeVersion === '2.1' || !host.themeEventCenter?.dispatch;
    const cartPage = host.document?.body?.getAttribute('data-template') === 'cart';
    if (useLegacy && legacyReady && !cartPage) {
      try { await refreshLegacyCart(legacyCart, items, context, host); } catch (_) { /* A theme UI failure must not fail a confirmed add. */ }
      try {
        if (typeof host.CustomEvent === 'function') host.document.dispatchEvent(new host.CustomEvent('quantity-breaks:cart-updated', { detail: { items, productId: context.productId, productHandle: context.productHandle } }));
      } catch (_) { /* Optional app listeners must not affect a confirmed add. */ }
      return;
    }
    if (context.themeVersion === '2.1' && (cartPage || !legacyCart) && host.routes?.cart_url && host.location) {
      try {
        const url = new URL(host.routes.cart_url, host.location.href);
        if (url.origin === host.location.origin) { host.location.assign(url.pathname + url.search); return; }
      } catch (_) { /* Fall back to other theme bridges if the native route is unavailable. */ }
    }
    const modernNotification = host.document?.body?.dataset.cartAddType === 'notification' && host.document.body.dataset.pageType !== 'cart'
      ? host.document.querySelector('theme-cart-notification') : null;
    const modernReady = modernNotification && typeof modernNotification.getRenderConfigs === 'function' && typeof modernNotification.replaceElement === 'function';
    const hasEventBridge = host.themeEventCenter?.dispatch && typeof host.ThemeEvent === 'function';
    if (modernReady && hasEventBridge) {
      try {
        const keys = await resolveCartLineKeys(items, context, host);
        items.forEach((item, index) => host.themeEventCenter.dispatch(new host.ThemeEvent('variant:added', {
          detail: { variantId: item.id, quantity: item.quantity, productId: item.productId || context.productId, productHandle: item.productHandle || context.productHandle, ...(keys[index] ? { lineItemKey: keys[index] } : {}) },
        })));
        await refreshModernNotification(modernNotification, keys, context, host);
        host.document.dispatchEvent(new host.CustomEvent('quantity-breaks:cart-updated', { detail: { items, productId: context.productId, productHandle: context.productHandle } }));
      } catch (_) { /* A failed notification cannot change a confirmed add. */ }
      return;
    }
    const bridges = [host.Shopify?.theme?.cart, host.theme?.cart, host.cart].filter(Boolean);
    for (const bridge of bridges) {
      try {
        if (typeof bridge.refresh === 'function') bridge.refresh();
        else if (typeof bridge.update === 'function') bridge.update();
        else if (typeof bridge.open === 'function') bridge.open();
      } catch (_) { /* Theme adapters are optional. */ }
    }
    try {
      const { cartResponse, fetcher, themeVersion, ...eventContext } = context;
      const detail = { items, ...eventContext };
      if (host.themeEventCenter?.dispatch && typeof host.ThemeEvent === 'function') {
        const keys = cartLineKeys(items, cartResponse);
        items.forEach((item, index) => host.themeEventCenter.dispatch(new host.ThemeEvent('variant:added', { detail: {
          variantId: item.id, quantity: item.quantity, productId: item.productId || context.productId, productHandle: item.productHandle || context.productHandle,
          ...(keys[index] ? { lineItemKey: keys[index] } : {}),
        } })));
        host.themeEventCenter.dispatch(new host.ThemeEvent('cart:open', { detail: { refresh: true } }));
      }
      const event = typeof host.CustomEvent === 'function' ? new host.CustomEvent('quantity-breaks:cart-updated', { detail })
        : host.document?.createEvent ? (() => { const created = host.document.createEvent('CustomEvent'); created.initCustomEvent('quantity-breaks:cart-updated', true, false, detail); return created; })() : null;
      if (event && host.document?.dispatchEvent) host.document.dispatchEvent(event);
      if (host.document?.dispatchEvent && typeof host.Event === 'function') host.document.dispatchEvent(new host.Event('cart:refresh', { bubbles: true }));
      if (host.document?.dispatchEvent && typeof host.CustomEvent === 'function') {
        host.document.dispatchEvent(new host.CustomEvent('cart:updated', { bubbles: true, detail }));
        for (const item of items) host.document.dispatchEvent(new host.CustomEvent('cart:item:added', { bubbles: true, detail: { item, ...eventContext } }));
      }
    } catch (_) { /* A missing event bridge must not fail a successful add. */ }
  }

  // BEGIN GENERATED OFFERS (scripts/sync-theme-offer-core.mjs)
  const OfferCore = (() => { const exports = {};
'use strict';

// Pure application protocol. Catalog prices and availability are never config fields.
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const integer = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max;
const id = value => typeof value === 'string' && value.trim().length > 0;
const uniqueIds = value => Array.isArray(value) && value.length > 0 && value.every(id) && new Set(value).size === value.length;
const clone = value => structuredClone(value);
function keys(raw, allowed, path, errors, optional = []) {
  if (!object(raw)) { errors.push(`${path} must be an object.`); return false; }
  for (const key of Object.keys(raw)) if (!allowed.includes(key)) errors.push(`Unknown ${path}.${key}.`);
  for (const key of allowed) if (!(key in raw) && !optional.includes(key)) errors.push(`${path}.${key} is required.`);
  return true;
}
function device(columns) {
  return { layout: { mode: 'grid', columns, columnGapPx: 12, rowGapPx: 12 }, image: { sizePx: 96, radiusPx: 6 } };
}
function defaultOfferModule(kind) {
  if (!['gifts', 'bundles'].includes(kind)) throw new Error('Unknown offer module kind.');
  return { version: 1, enabled: false, selectionMode: kind === 'gifts' ? 'all_eligible' : 'single', quantityMode: 'fixed', quotaScope: 'main_product', display: { showImage: true, labelPosition: 'corner', showSavings: true }, items: [], style: { desktop: device(3), mobile: device(1) } };
}
function normalizeOfferModule(raw, kind) {
  const defaults = defaultOfferModule(kind);
  if (raw === undefined) return defaults;
  if (!object(raw)) throw new Error(`${kind} must be an object.`);
  const candidate = { ...defaults, ...clone(raw) };
  // Historical modules retain their rule display fallback until edited.
  if (raw.display === undefined) delete candidate.display;
  if (raw.style !== undefined && !object(raw.style)) throw new Error(`${kind}.style must be an object.`);
  candidate.style = { ...defaults.style, ...candidate.style };
  for (const name of ['desktop', 'mobile']) {
    const source = candidate.style[name];
    if (!object(source)) throw new Error(`${kind}.style.${name} must be an object.`);
    candidate.style[name] = { ...defaults.style[name], ...source,
      layout: source.layout === undefined ? clone(defaults.style[name].layout) : object(source.layout) ? { ...defaults.style[name].layout, ...source.layout } : source.layout,
      image: source.image === undefined ? clone(defaults.style[name].image) : object(source.image) ? { ...defaults.style[name].image, ...source.image } : source.image };
  }
  const errors = validateOfferModule(candidate, kind);
  if (errors.length) throw new Error(errors.join(' '));
  // Validate historical values before reducing them: malformed quantities/IDs
  // must never become a valid discounted item by normalization.
  candidate.items.sort((a, b) => a.displayOrder - b.displayOrder);
  if (kind === 'bundles') candidate.items = candidate.items.map(rule => ({ ...rule, quantity: 1 }));
  return candidate;
}
function normalizeOfferModules(campaign) {
  return { ...campaign,
    ...(campaign.gifts !== undefined ? { gifts: normalizeOfferModule(campaign.gifts, 'gifts') } : {}),
    ...(campaign.bundles !== undefined ? { bundles: normalizeOfferModule(campaign.bundles, 'bundles') } : {}),
  };
}
function validateOfferModule(raw, kind, tiers) {
  const errors = [];
  if (raw === undefined) return errors;
  if (!['gifts', 'bundles'].includes(kind)) return ['Unknown offer module kind.'];
  if (!keys(raw, ['version','enabled','selectionMode','quantityMode','quotaScope','items','style','display','displayOrder'], kind, errors, ['display','displayOrder'])) return errors;
  if (raw.display !== undefined && keys(raw.display, ['showImage','labelPosition','showSavings','hideUntilUnlocked','showLockedProductInfo'], `${kind}.display`, errors, ['showSavings','hideUntilUnlocked','showLockedProductInfo'])) {
    for (const key of ['hideUntilUnlocked','showLockedProductInfo']) if (raw.display[key] !== undefined && typeof raw.display[key] !== 'boolean') errors.push(`${kind}.display.${key} must be boolean.`);
    if (typeof raw.display.showImage !== 'boolean') errors.push(`${kind}.display.showImage must be boolean.`);
    if (!['corner','below_title'].includes(raw.display.labelPosition)) errors.push(`${kind}.display.labelPosition is invalid.`);
    if (raw.display.showSavings !== undefined && typeof raw.display.showSavings !== 'boolean') errors.push(`${kind}.display.showSavings must be boolean.`);
  }
  if (raw.displayOrder !== undefined && !integer(raw.displayOrder, 0, 1)) errors.push(`${kind}.displayOrder must be 0 or 1.`);
  if (raw.version !== 1) errors.push(`${kind}.version must be 1.`);
  if (typeof raw.enabled !== 'boolean') errors.push(`${kind}.enabled must be boolean.`);
  if (!(kind === 'gifts' ? ['all_eligible'] : ['single','multiple']).includes(raw.selectionMode)) errors.push(`${kind}.selectionMode is invalid.`);
  if (raw.quantityMode !== 'fixed' || raw.quotaScope !== 'main_product') errors.push(`${kind} requires fixed quantities per main_product.`);
  if (!Array.isArray(raw.items)) errors.push(`${kind}.items must be an array.`);
  else {
    if (raw.enabled && raw.items.length === 0) errors.push(`${kind}.items must not be empty when enabled.`);
    const ruleIds = new Set(), orders = new Set(), currencies = new Map();
    for (const [index, rule] of raw.items.entries()) {
      const path = `${kind}.items[${index}]`;
      if (!keys(rule, ['ruleId','displayOrder','productId','allowedVariantIds','quantity','label','labelPosition','showImage','showSavings','discountType','discountValue','marketOverrides','trigger'], path, errors, ['marketOverrides','showSavings'])) continue;
      if (!id(rule.ruleId) || ruleIds.has(rule.ruleId)) errors.push(`${path}.ruleId must be unique and nonempty.`);
      else ruleIds.add(rule.ruleId);
      if (!integer(rule.displayOrder) || orders.has(rule.displayOrder)) errors.push(`${path}.displayOrder must be a unique safe nonnegative integer.`);
      else orders.add(rule.displayOrder);
      if (!id(rule.productId)) errors.push(`${path}.productId must be a nonempty string ID.`);
      if (!uniqueIds(rule.allowedVariantIds)) errors.push(`${path}.allowedVariantIds must contain unique nonempty string IDs.`);
      if (!integer(rule.quantity, 1)) errors.push(`${path}.quantity must be a positive safe integer.`);
      if (typeof rule.label !== 'string') errors.push(`${path}.label must be text.`);
      if (!['corner','below_title'].includes(rule.labelPosition)) errors.push(`${path}.labelPosition is invalid.`);
      if (rule.showSavings !== undefined && typeof rule.showSavings !== 'boolean') errors.push(`${path}.showSavings must be boolean.`);
      if (typeof rule.showImage !== 'boolean') errors.push(`${path}.showImage must be boolean.`);
      if (!['fixed_amount','fixed_price','percentage'].includes(rule.discountType) || !integer(rule.discountValue) || (rule.discountType === 'percentage' && rule.discountValue > 10000)) errors.push(`${path} has an invalid discount.`);
      if (kind === 'gifts' && (rule.discountType !== 'fixed_price' || rule.discountValue !== 0)) errors.push(`${path} gifts must be free (fixed_price 0).`);
      if (rule.marketOverrides !== undefined) {
        if (!object(rule.marketOverrides)) errors.push(`${path}.marketOverrides must be an object.`);
        else for (const [market, override] of Object.entries(rule.marketOverrides)) {
          if (!id(market) || !object(override)) { errors.push(`${path} invalid market override.`); continue; }
          if (override.mode === 'auto_convert') keys(override, ['mode'], `${path}.marketOverrides.${market}`, errors);
          else if (override.mode === 'specified_amount') {
            keys(override, ['mode','currencyCode','amountMinor'], `${path}.marketOverrides.${market}`, errors);
            if (!['fixed_amount','fixed_price'].includes(rule.discountType) || !integer(override.amountMinor) || typeof override.currencyCode !== 'string' || !/^[A-Z]{3}$/.test(override.currencyCode)) errors.push(`${path} invalid specified market amount.`);
            if (kind === 'gifts' && override.amountMinor !== 0) errors.push(`${path} gifts must be free in every market.`);
            if (currencies.has(market) && currencies.get(market) !== override.currencyCode) errors.push(`${path} market currency must be consistent.`);
            currencies.set(market, override.currencyCode);
          } else errors.push(`${path} invalid market mode.`);
        }
      }
      if (!object(rule.trigger)) errors.push(`${path}.trigger must be an object.`);
      else if (rule.trigger.type === 'tiers') {
        keys(rule.trigger, ['type','tierIds'], `${path}.trigger`, errors);
        if (!uniqueIds(rule.trigger.tierIds) || (Array.isArray(tiers) && rule.trigger.tierIds.some(tierId => !tiers.some(t => t?.tierId === tierId && integer(t.quantity, 1))))) errors.push(`${path}.trigger contains invalid tier IDs.`);
      } else if (rule.trigger.type === 'quantity') {
        keys(rule.trigger, ['type','operator','quantity'], `${path}.trigger`, errors);
        if (!['gt','gte','eq'].includes(rule.trigger.operator) || !integer(rule.trigger.quantity, 1)) errors.push(`${path}.trigger quantity is invalid.`);
      } else errors.push(`${path}.trigger type is invalid.`);
      if (Array.isArray(tiers) && !offerUnlockTier(rule, tiers)) errors.push(`${path}.trigger is unreachable from configured tiers.`);
    }
  }
  if (keys(raw.style, ['desktop','mobile'], `${kind}.style`, errors)) for (const name of ['desktop','mobile']) {
    const style = raw.style[name], path = `${kind}.style.${name}`;
    if (!keys(style, ['layout','image','colors','typography','card','badge','lock'], path, errors, ['colors','typography','card','badge','lock'])) continue;
    if (keys(style.layout, ['mode','columns','columnGapPx','rowGapPx','cardLayout'], `${path}.layout`, errors, ['cardLayout'])) {
      if (!['grid','carousel'].includes(style.layout.mode) || ![1,2,3].includes(style.layout.columns)) errors.push(`${path} invalid layout.`);
      if (style.layout.cardLayout !== undefined && !['stacked','horizontal','grid','list', ...(kind === 'gifts' ? ['tiered'] : [])].includes(style.layout.cardLayout)) errors.push(`${path}.layout.cardLayout is invalid.`);
      for (const key of ['columnGapPx','rowGapPx']) if (!integer(style.layout[key], 0, 128)) errors.push(`${path}.${key} must be 0–128px.`);
    }
    if (keys(style.image, ['sizePx','radiusPx'], `${path}.image`, errors)) {
      if (!integer(style.image.sizePx, 1, 1024) || !integer(style.image.radiusPx, 0, 1024)) errors.push(`${path} invalid image dimensions.`);
    }
    if (style.lock !== undefined && keys(style.lock, ['blurPx'], `${path}.lock`, errors) && !integer(style.lock.blurPx, 0, 20)) errors.push(`${path}.lock.blurPx must be 0–20px.`);
    if (style.card !== undefined && keys(style.card, ['radiusPx'], `${path}.card`, errors) && !integer(style.card.radiusPx, 0, 1024)) errors.push(`${path}.card.radiusPx must be 0–1024px.`);
    if (style.badge !== undefined && keys(style.badge, ['radiusPx'], `${path}.badge`, errors) && !integer(style.badge.radiusPx, 0, 1024)) errors.push(`${path}.badge.radiusPx must be 0–1024px.`);
    if (style.colors !== undefined) {
      if (!object(style.colors)) errors.push(`${path}.colors must be an object.`);
      else for (const value of Object.values(style.colors)) if (typeof value !== 'string' || !/^#[\da-f]{6}([\da-f]{2})?$/i.test(value)) errors.push(`${path} colors must be #RRGGBB or #RRGGBBAA.`);
    }
    if (style.typography !== undefined) {
      if (!object(style.typography)) errors.push(`${path}.typography must be an object.`);
      else for (const [key, font] of Object.entries(style.typography)) {
        if (keys(font, ['sizePx','weight'], `${path}.typography.${key}`, errors) && (!integer(font.sizePx, 1) || !integer(font.weight, 100, 900) || font.weight % 100)) errors.push(`${path} invalid font.`);
      }
    }
  }
  return errors;
}
// Presentation order only; discount/eligibility projection remains independent.
function offerModuleOrder(gifts, bundles, publicOrder) {
  if (Array.isArray(publicOrder) && publicOrder.length === 2 && new Set(publicOrder).size === 2 && publicOrder.every(kind => kind === 'gifts' || kind === 'bundles')) return [...publicOrder];
  return (bundles?.displayOrder ?? 1) < (gifts?.displayOrder ?? 0) ? ['bundles', 'gifts'] : ['gifts', 'bundles'];
}
exports.offerModuleOrder = offerModuleOrder;
function offerEligible(rule, tiers, mainQuantity) {
  if (!object(rule?.trigger) || !integer(mainQuantity, 1)) return false;
  const trigger = rule.trigger;
  if (trigger.type === 'quantity' && integer(trigger.quantity, 1)) {
    return trigger.operator === 'gt' ? mainQuantity > trigger.quantity : trigger.operator === 'gte' ? mainQuantity >= trigger.quantity : trigger.operator === 'eq' && mainQuantity === trigger.quantity;
  }
  if (trigger.type !== 'tiers' || !uniqueIds(trigger.tierIds) || !Array.isArray(tiers)) return false;
  const reached = tiers.filter(tier => id(tier?.tierId) && integer(tier.quantity, 1) && tier.quantity <= mainQuantity).sort((a,b) => b.quantity - a.quantity)[0];
  return !!reached && trigger.tierIds.includes(reached.tierId);
}
function offerUnlockTier(rule, tiers) {
  if (!Array.isArray(tiers)) return undefined;
  return [...tiers].filter(tier => id(tier?.tierId) && integer(tier.quantity, 1) && offerEligible(rule, tiers, tier.quantity)).sort((a,b) => a.quantity - b.quantity || (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.tierId.localeCompare(b.tierId))[0];
}
function offerQuota(rule, tiers, mainProducts) {
  if (!integer(rule?.quantity, 1) || !Array.isArray(mainProducts)) return 0;
  const quantities = new Map();
  for (const item of mainProducts) {
    if (!id(item?.productId) || item.productId === rule.productId) continue;
    // Dropping a malformed row can falsely satisfy eq or highest-tier triggers.
    if (!integer(item.quantity, 1)) return 0;
    const total = (quantities.get(item.productId) ?? 0) + item.quantity;
    if (!integer(total, 1)) return 0;
    quantities.set(item.productId, total);
  }
  const count = [...quantities.values()].filter(quantity => offerEligible(rule, tiers, quantity)).length;
  const quota = count * rule.quantity;
  return integer(quota) ? quota : 0;
}
// A specified bundle amount is supplemental: fixed tiers decide which amount
// applies. Percent/none tiers keep the existing independent bundle context.
// null means a required amount is missing; undefined uses the shop base amount.
function offerMarketOverrideForTier(rule, tier, marketId) {
  const own = marketId ? rule.marketOverrides?.[marketId] : undefined;
  if (!tier || !['fixed_amount','fixed_price','bundle_fixed_amount','bundle_fixed_price'].includes(tier.discountType)) return own;
  const main = marketId ? tier.marketOverrides?.[marketId] : undefined;
  if (main?.mode !== 'specified_amount') return undefined;
  if (rule.discountType === 'percentage') return undefined;
  if (own?.mode === 'specified_amount' && own.amountMinor === 0 || rule.discountValue === 0 && own?.mode !== 'specified_amount') return { mode: 'specified_amount', currencyCode: main.currencyCode, amountMinor: 0 };
  return own?.mode === 'specified_amount' && own.currencyCode === main.currencyCode ? own : null;
}
exports.offerMarketOverrideForTier = offerMarketOverrideForTier;

// Older WebViews can format currency without enumerating it. NumberFormat
// alone accepts invented three-letter codes. Use a snapshot of the Node 22
// Intl currency list only when enumeration is unavailable.
let supportedCurrencies;
function supportsOfferCurrency(code) {
  if (!/^[A-Z]{3}$/.test(code)) return false;
  if (!supportedCurrencies) {
    const codes = typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('currency')
      : 'AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HRK HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XDR XOF XPF XSU YER ZAR ZMW ZWG ZWL'.split(' ');
    supportedCurrencies = new Set(codes);
  }
  return supportedCurrencies.has(code);
}
exports.supportsOfferCurrency = supportsOfferCurrency;

// Returns per-unit savings, not the resulting price. auto_convert requires the caller
// to supply a trusted converted specified_amount; this pure core does no FX lookup.
function offerDiscountMinor(unitPrice, rule, override) {
  if (!integer(unitPrice) || !integer(rule?.discountValue)) return 0;
  if (override !== undefined && (!object(override) || override.mode !== 'specified_amount' || !integer(override.amountMinor) || !/^[A-Z]{3}$/.test(override.currencyCode))) return 0;
  const value = override?.amountMinor ?? rule.discountValue;
  if (rule.discountType === 'fixed_amount') return Math.min(unitPrice, value);
  if (rule.discountType === 'fixed_price') return Math.max(0, unitPrice - value);
  if (rule.discountType !== 'percentage' || override !== undefined || value > 10000) return 0;
  const finalPrice = (BigInt(unitPrice) * BigInt(10000 - value) + 5000n) / 10000n;
  return unitPrice - Number(finalPrice);
}
function effectiveOfferColumns(width, layout) {
  if (!Number.isFinite(width) || width <= 0 || !object(layout) || ![1,2,3].includes(layout.columns) || !integer(layout.columnGapPx)) return 1;
  return Math.max(1, Math.min(layout.columns, Math.floor((width + layout.columnGapPx) / (100 + layout.columnGapPx))));
}
exports.defaultOfferModule = defaultOfferModule;
exports.normalizeOfferModule = normalizeOfferModule;
exports.normalizeOfferModules = normalizeOfferModules;
exports.validateOfferModule = validateOfferModule;
exports.offerEligible = offerEligible;
exports.offerUnlockTier = offerUnlockTier;
exports.offerQuota = offerQuota;
exports.offerDiscountMinor = offerDiscountMinor;
exports.effectiveOfferColumns = effectiveOfferColumns;

// Replace in one pass so product text containing placeholders stays literal.
function formatOfferReceiptName(template, productTitle, variantName) {
  return template.replace(/\{(product_title|variant_name)\}/g, (_match, name) =>
    name === 'product_title' ? productTitle : variantName);
}

exports.formatOfferReceiptName = formatOfferReceiptName;

// Keep actual option values in catalog order. Older themes only supply a title.
function offerVariantName(title, values, id) {
  const clean = value => {
    const text = typeof value === 'string' ? value.trim() : '';
    return /^default\s+title$/i.test(text) ? '' : text;
  };
  const options = values.map(clean).filter(Boolean);
  return options.length ? options.join(' / ') : title === id ? '' : clean(title);
}
exports.offerVariantName = offerVariantName;

// Split the template before interpolation. Product names and options are literal text.
// Preserve custom word order and phrasing when the variant isn't a trailing field.
function offerReceiptParts(template, productTitle, variantName) {
  const trailing = /[\s·•|,，、:：–—-]*\{variant_name\}\s*$/;
  if (trailing.test(template)) {
    const prefix = variantName ? template.slice(0, template.lastIndexOf('{variant_name}')) : template.replace(trailing, '');
    if (prefix.includes('{product_title}') && !prefix.includes('{variant_name}')) {
      return { title: formatOfferReceiptName(prefix, productTitle, ''), detail: variantName };
    }
  }
  const text = variantName ? template : template
    .replace(/^\s*\{variant_name\}[\s·•|,，、:：–—-]*/, '')
    .replace(/\s*[(（]\s*\{variant_name\}\s*[)）]/g, '')
    .replace(trailing, '');
  return { title: formatOfferReceiptName(text, productTitle, variantName), detail: '' };
}
exports.offerReceiptParts = offerReceiptParts;

// Group only displayed rows. Selection, totals and cart payload remain per unit.
function receiptUnits(units) {
  const rows = new Map();
  for (const unit of units) {
    const key = JSON.stringify([unit.role, unit.ruleId, unit.id]);
    const row = rows.get(key);
    if (row) row.quantity++;
    else rows.set(key, { ...unit, quantity: 1 });
  }
  return [...rows.values()];
}
exports.receiptUnits = receiptUnits;

// Themes may encode an unset compare-at as zero. Fall back per selected
// unit, keeping a genuine zero selling price and never inventing a missing one.
function giftOriginalTotalMinor(units) {
  if (!units.length) return undefined;
  let total = 0;
  for (const unit of units) {
    if (!integer(unit?.priceMinor)) return undefined;
    const { priceMinor, compareAtPriceMinor } = unit;
    total += integer(compareAtPriceMinor) && compareAtPriceMinor > priceMinor ? compareAtPriceMinor : priceMinor;
    if (!integer(total)) return undefined;
  }
  return total;
}
exports.giftOriginalTotalMinor = giftOriginalTotalMinor;

// Preserve token identity for safe rendering: only price variables are struck.
// Merchant text and translations stay literal, never nested templates or HTML.
function formatGiftLabelParts(template, originalPrice, price, discountText) {
  if ((template.includes('{original_price}') && originalPrice === undefined) ||
      (template.includes('{price}') && price === undefined)) return [];
  const values = { original_price: originalPrice, price, discount_text: discountText };
  const parts = [];
  let offset = 0;
  for (const match of template.matchAll(/\{(original_price|price|discount_text)\}/g)) {
    if (match.index > offset) parts.push({ text: template.slice(offset, match.index), strikethrough: false });
    parts.push({ text: values[match[1]], strikethrough: match[1] !== 'discount_text' });
    offset = match.index + match[0].length;
  }
  if (offset < template.length) parts.push({ text: template.slice(offset), strikethrough: false });
  return parts;
}
exports.formatGiftLabelParts = formatGiftLabelParts;

function formatGiftLabel(template, originalPrice, price, discountText) {
  return formatGiftLabelParts(template, originalPrice, price, discountText).map(part => part.text).join('');
}
exports.formatGiftLabel = formatGiftLabel;

// Badge variables never recursively expand merchant wording or produce unknown money.
function formatBundleLabel(template, discountText, savingAmount, discountValue) {
  if ((template.includes('{saving_amount}') && savingAmount === undefined) ||
      (template.includes('{discount_value}') && discountValue === undefined)) return '';
  const values = { discount_text: discountText, saving_amount: savingAmount, discount_value: discountValue };
  return template.replace(/\{(discount_text|saving_amount|discount_value)\}/g, (_match, key) => values[key]);
}
exports.formatBundleLabel = formatBundleLabel;

const bundleCartLabels = {
 en:'Bundled products',id:'Produk bundel',ms:'Produk pakej',ar:'منتجات الحزمة',bg:'Продукти в комплект',cs:'Produkty v sadě',da:'Produkter i pakken',de:'Bundle-Produkte',el:'Προϊόντα πακέτου',es:'Productos del paquete',et:'Komplekti tooted',fi:'Pakettituotteet',fr:'Produits du lot',hi:'बंडल उत्पाद',hr:'Proizvodi u paketu',hu:'Csomagtermékek',it:'Prodotti del pacchetto',ja:'セット商品',ko:'묶음 상품',lt:'Rinkinio prekės',lv:'Komplekta preces',nb:'Pakkeprodukter',nl:'Bundelproducten',pl:'Produkty w zestawie','pt-br':'Produtos do pacote','pt-pt':'Produtos do conjunto',ro:'Produse din pachet',ru:'Товары в комплекте',sk:'Produkty v súprave',sl:'Izdelki v paketu',sv:'Paketprodukter',th:'สินค้าในชุด',tr:'Paket ürünleri',uk:'Товари в комплекті',vi:'Sản phẩm theo bộ','zh-hans':'捆绑商品','zh-hant':'捆綁商品'
};
function bundleCartLabel(locale) {
  const code = String(locale || 'en').toLowerCase();
  const prefix = bundleCartLabels[code] || bundleCartLabels[code.split('-')[0]] || bundleCartLabels.en;
  return prefix + ' · {product_title} · {variant_name}';
}
exports.bundleCartLabel = bundleCartLabel;

// Allocate the configured quantity in full. Never silently reduce a gift.
// Reserve explicit choices first, starting with the most recent edit.
function allocateOfferUnits(options, count, choices, latest) {
  const remaining = new Map(options.map(v => [v.id, v.inventoryLimit ?? Infinity]));
  const result = Array(count);
  const take = (i, v) => {
    if (!v || !(remaining.get(v.id) > 0)) return;
    result[i] = v;
    remaining.set(v.id, remaining.get(v.id) - 1);
  };
  if (Number.isInteger(latest) && latest >= 0 && latest < count)
    take(latest, options.find(v => v.id === choices[latest]));
  for (let i = 0; i < count; i++) {
    if (!result[i] && choices[i]) take(i, options.find(v => v.id === choices[i]));
  }
  for (let i = 0; i < count; i++) {
    if (!result[i]) take(i, options.find(v => remaining.get(v.id) > 0));
    if (!result[i]) return [];
  }
  return result;
}
exports.allocateOfferUnits = allocateOfferUnits;

// Gifts are automatic. A bundle needs one additional unit, even when its
// card is displayed first. Keep the original limit for the final cart check.
function createGiftReservation() {
  const used = new Map();
  return {
    reserve(units) {
      for (const v of units) {
        const slot = used.get(v.id) || { count: 0, limit: Infinity };
        slot.count++;
        slot.limit = Math.min(slot.limit, v.inventoryLimit ?? Infinity);
        used.set(v.id, slot);
      }
    },
    hasSpare(v) {
      const slot = used.get(v.id);
      return !slot || slot.count < Math.min(slot.limit, v.inventoryLimit ?? Infinity);
    },
  };
}
exports.createGiftReservation = createGiftReservation;

// Count the units of each SKU across all roles in this submission only.
function exceedsUnitLimit(units) {
  const remaining = new Map();
  for (const unit of units) {
    const left = remaining.get(unit.id) || { limit: Infinity, count: 0 };
    left.limit = Math.min(left.limit, unit.inventoryLimit ?? Infinity);
    if (++left.count > left.limit) return true;
    remaining.set(unit.id, left);
  }
  return false;
}
exports.exceedsUnitLimit = exceedsUnitLimit;

return exports; })();
  // Included in the existing app-block asset. No accessory asset/network request
  // is introduced for legacy or disabled modules. Business math comes from core.
  const offerBlockState = new WeakMap();
  const campaignRequests = new Map();
  const offerId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,127}$/i.test(value);
  const safeAmount = value => Number.isSafeInteger(value) && value >= 0;
  const propertyNames = ['_qb_protocol','_qb_campaign','_qb_role','_qb_rule','_qb_source_product','_qb_context'];
  function propertyIdentity(properties) {
    if (properties == null || (Array.isArray(properties) && properties.length === 0) || (!Array.isArray(properties) && typeof properties === 'object' && Object.keys(properties).length === 0)) return '';
    if (!Array.isArray(properties)) return null;
    const values = new Map();
    for (const p of properties) {
      if (!p || typeof p.name !== 'string' || typeof p.value !== 'string' || values.has(p.name)) return null;
      // Compare effective visibility: cart responses may include legacy show
      // defaults even when the request uses roleVisibility alone.
      let visibility=p.roleVisibility;
      if(visibility==null || visibility==='')visibility=p.show===true?'all':p.show===false || p.show==null?'none':null;
      if(!['customer','merchant','all','none'].includes(visibility))return null;
      const urls = p.type === 'link' || p.type === 'picture' ? p.urls : null;
      if (urls !== null && (!Array.isArray(urls) || urls.some(url => typeof url !== 'string'))) return null;
      values.set(p.name, [p.value,p.type,visibility,...(urls === null ? [] : [urls])]);
    }
    return JSON.stringify([...values].sort(([a],[b]) => a.localeCompare(b)));
  }
  function cartIdentity(line) {
    const id = line.variant_id || line.id;
    const properties = propertyIdentity(line.properties);
    return typeof id === 'string' && properties !== null ? JSON.stringify([id, properties]) : null;
  }
  function compositeQuantities(cart) {
    if (!Array.isArray(cart?.items)) return null;
    const result = new Map();
    for (const line of cart.items) {
      const key = cartIdentity(line);
      if (!key || !safeAmount(line.quantity)) return null;
      const total = (result.get(key) || 0) + line.quantity;
      if (!safeAmount(total)) return null;
      result.set(key,total);
    }
    return result;
  }
  function discountSourceProperty(context) {
    if (!offerId(context?.campaignId) || typeof context.campaignName !== 'string' || !context.campaignName.trim()) return null;
    return {name:'Discount Source',value:context.campaignName,type:'text',roleVisibility:'merchant'};
  }
  function buildCompositeItems(main, accessories, context) {
    if (!offerId(context.campaignId) || !offerId(context.productId) || !offerId(context.context)) throw Error('Invalid composite context');
    const all = [...main.map(item => ({...item,role:'main',productId:context.productId,handle:context.productHandle})), ...accessories];
    const grouped = new Map();
    for (const item of all) {
      if (!offerId(item.id) || !offerId(item.productId) || !['main','gift','bundle'].includes(item.role) || !Number.isSafeInteger(item.quantity) || item.quantity <= 0 || (item.role !== 'main' && (!offerId(item.ruleId) || item.productId === context.productId))) throw Error('Invalid composite item');
      const data = { _qb_protocol:'gift-bundles-v1', _qb_campaign:context.campaignId, _qb_role:item.role, ...(item.role !== 'main' ? {_qb_rule:item.ruleId} : {}), _qb_source_product:context.productId, _qb_context:context.context };
      const properties = propertyNames.filter(name => name in data).map(name => ({name,value:data[name],type:'text',roleVisibility:'none'}));
      if (item.role === 'gift' || item.role === 'bundle') {
        const value = context.productTitle || context.productHandle || context.productId;
        if (typeof value !== 'string' || !value.trim()) throw Error('Invalid source title');
        properties.push({name:item.role === 'gift' ? 'Gift Source' : 'Bundle Source',value,type:'text',roleVisibility:'merchant'});
      }
      const discountSource = discountSourceProperty(context);
      if (discountSource) properties.push(discountSource);
      const line = { id:item.id,quantity:item.quantity,properties,productId:item.productId,productHandle:item.handle || '' };
      const key = cartIdentity(line), prior = grouped.get(key);
      if (prior) { prior.quantity += item.quantity; if (!Number.isSafeInteger(prior.quantity)) throw Error('Unsafe quantity'); }
      else grouped.set(key,line);
    }
    // An actual Product/variant cannot simultaneously act as main/accessory.
    const mainIds = new Set(all.filter(i => i.role === 'main').map(i => i.id));
    if (all.some(i => i.role !== 'main' && mainIds.has(i.id))) throw Error('Conflicting roles');
    return [...grouped.values()];
  }
  async function boundedCartRequest(work) {
    if (typeof setTimeout !== 'function') return work();
    const controller=typeof scope.AbortController==='function'?new scope.AbortController():null;
    let timer;
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller?.abort();reject(Error('Cart deadline'));},8000);});
    try{return await Promise.race([work(controller?.signal),deadline]);}
    finally{clearTimeout(timer);}
  }

  async function addComposite(items, fetcher, cartReader, beforeWrite) {
    const expected = compositeQuantities({items});
    if (!expected || !items.length) return {status:'invalid'};
    const read = cartReader || (async signal => {
      const response = await fetcher('/api/carts/ajax-cart',{method:'GET',credentials:'same-origin',headers:{Accept:'application/json'},...(signal?{signal}:{})});
      return response.ok ? response.json() : null;
    });
    let before = null;
    try { before = compositeQuantities(await boundedCartRequest(read)); } catch (_) { /* unknown pre-write state */ }
    if (beforeWrite && !await beforeWrite()) return {status:'cancelled'};
    async function confirm() {
      let cart = null;
      try { cart = await boundedCartRequest(read); } catch (_) { /* read only, never retry writes */ }
      const after = compositeQuantities(cart);
      const confirmed = before && after && [...expected].every(([key,q]) => (after.get(key)||0) - (before.get(key)||0) >= q);
      return confirmed ? {status:'added',cartResponse:cart} : {status:'uncertain',resolve:confirm};
    }
    try {
      const {response,body}=await boundedCartRequest(async signal=>{
        const response=await fetcher('/cart/add',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},...(signal?{signal}:{}),body:JSON.stringify({items:items.map(({id,quantity,properties})=>({id,quantity,properties}))})});
        let body=null;
        try{body=await response.json();}catch(_){ /* unreadable write result */ }
        return {response,body};
      });
      if (cartStockRejected(response,body)) return {status:'invalid',reason:'unavailable',httpStatus:response.status};
      if (!response.ok && response.status >= 400 && response.status < 500) return {status:'failed',httpStatus:response.status};
      const actual = compositeQuantities(body);
      return response.ok && actual && [...expected].every(([key,q]) => (actual.get(key)||0) >= q)
        ? {status:'added',cartResponse:body} : confirm();
    } catch (_) { return confirm(); }
  }
  function nativePriceMinor(text, currency, themeVersion) {
    if (typeof text !== 'string' || !/^\d+(?:\.\d+)?$/.test(text)) return null;
    let decimals;
    try {
      if (!OfferCore.supportsOfferCurrency(currency)) return null;
      decimals = currencyFractionDigits(currency);
    } catch (_) { return null; }
    // OS3 price is hundredths of major units; Handlebars price is the
    // currency subunit. Exact rational arithmetic rejects lossy conversion.
    const [whole,fraction=''] = text.split('.');
    const numerator = BigInt(whole + fraction) * (themeVersion === '2.1' ? 1n : 10n ** BigInt(decimals));
    const denominator = 10n ** BigInt(fraction.length) * (themeVersion === '2.1' ? 1n : 100n);
    if (numerator % denominator) return null;
    const result = Number(numerator / denominator);
    return safeAmount(result) ? result : null;
  }
  function offerImageUrl(value) {
    const image=typeof value==='string'?value.trim():'';
    if(/^data:image\//i.test(image))return image;
    try {
      const url=new URL(image.startsWith('//')?'https:'+image:image);
      return ['http:','https:'].includes(url.protocol)?url.href:'';
    } catch (_) { return ''; }
  }
  function readNativeOffers(block) {
    const root = block.querySelector('[data-offer-native-catalog]');
    if (!root) return null;
    const products = new Map(), entries = [], owners = new Map();
    const unpublished = new Map(Array.from(root.querySelectorAll("[data-offer-unpublished]"), node => [node.dataset.offerUnpublished, node.dataset.handle]));
    for (const node of root.querySelectorAll('[data-offer-product]')) {
      const id = node.dataset.offerProduct;
      if (!offerId(id) || products.has(id)) return null;
      const variants = [], seen = new Set();
      for (const v of node.querySelectorAll('[data-offer-variant]')) {
        const variantId = v.dataset.offerVariant;
        if (!offerId(variantId) || seen.has(variantId)) return null;
        if(owners.has(variantId) && owners.get(variantId)!==id)return null;
        owners.set(variantId,id);
        seen.add(variantId);
        const values = [1, 2, 3, 4, 5].map(index => v.dataset['option' + index]);
        const title = OfferCore.offerVariantName(v.dataset.title, values, variantId);
        variants.push({id:variantId,title,inventoryLimit:unitLimit(v.dataset),available:v.dataset.available==='true'?true:v.dataset.available==='false'?false:null,priceMinor:nativePriceMinor(v.dataset.price,root.dataset.currency,block.dataset.themeVersion),compareAtPriceMinor:nativePriceMinor(v.dataset.compareAtPrice,root.dataset.currency,block.dataset.themeVersion),image:offerImageUrl(v.dataset.image)});
      }
      products.set(id,{id,handle:node.dataset.handle,title:node.dataset.title || node.dataset.handle,image:offerImageUrl(node.dataset.image),variants});
    }
    for (const node of root.querySelectorAll('[data-offer-entry]')) entries.push({id:node.dataset.offerEntry,digest:node.dataset.digest,refs:Array.from(node.querySelectorAll('[data-offer-ref]'),r=>({id:r.dataset.offerRef,handle:r.dataset.handle,variantIds:Array.from(r.querySelectorAll('[data-offer-allowed]'),v=>v.dataset.offerAllowed)}))});
    return {currency:root.dataset.currency,locale:root.dataset.locale,country:root.dataset.countryCode || '',products,entries,unpublished};
  }
  const contextAttributes = [
    'data-shop', 'data-shop-id', 'data-theme-version', 'data-product-id', 'data-product-handle',
    'data-product-title', 'data-product-available', 'data-currency', 'data-shop-currency',
    'data-country-code', 'data-locale', 'data-offer-native',
  ];
  function offerContext(block) {
    return JSON.stringify(contextAttributes.map(name => block.getAttribute(name)));
  }
  function createOffers(block,campaign,envelope,native,state,doc,copy,currency,shopCurrency,locale,mediaQuery,chooseTier,rerender,inline = false) {
    const container = element(doc,'div','qb-offers');
    const descriptor = campaign.catalogIndex;
    const matches = native?.entries.filter(entry=>entry.id===campaign.id && entry.digest===descriptor?.digest) || [];
    const trusted = offerId(campaign.id) && envelope?.version===2 && envelope.clientFeatures==='gift-bundles-v1' && Number.isSafeInteger(campaign.revision) && campaign.revision>=0 && campaign.catalogSource==='theme' && descriptor?.namespace==='qb_test_offers' && descriptor.key==='catalog_v1' && descriptor.version===1 && /^[a-f0-9]{64}$/.test(descriptor.digest) && campaign.offerCapability?.protocol==='gift-bundles-v1' && campaign.offerCapability.functionVerified===true && matches.length===1 && native.currency===currency && normalizeLocale(native.locale)===locale && native.country===(block.dataset.countryCode || '');
    const entry = matches[0];
    const groups = [];
    for (const kind of OfferCore.offerModuleOrder(campaign.gifts,campaign.bundles,campaign.offerModuleOrder)) {
      if (!campaign[kind]?.enabled) continue;
      try {
        const module=OfferCore.normalizeOfferModule(campaign[kind],kind);
        const items=module.items.filter(rule=>rule.productId!==block.dataset.productId);
        if(items.length)groups.push({kind,module:{...module,items}});
      } catch (_) { /* malformed extras cannot break main */ }
    }
    const mainQualifies = true;
    const mainProducts = quantity=>[{productId:block.dataset.productId,quantity}];
    const validRules = new Set(groups.flatMap(g=>g.module.items.map(r=>r.ruleId)));
    for (const key of state.choices.keys()) if (!validRules.has(key)) state.choices.delete(key);
    const sellable = v=>v?.available===true && safeAmount(v.priceMinor);
    let quote={lines:[],original:0,savings:0,discounted:0,quantity:0,safe:true};
    function invalidate() {
      for(const card of container.querySelectorAll('[data-included="true"]')) {
        card.dataset.included='false';
        const label=card.querySelector('.qb-offer-state');
        if(label)label.textContent=copy('widget.offer_unavailable','Unavailable');
      }
      quote={lines:[],original:0,savings:0,discounted:0,quantity:0,safe:false};
      return quote;
    }
    let disposeLayout=[];
    function render(quantity, activeQuantity = quantity) {
      const selectedQuantity=inline ? activeQuantity : quantity;
      disposeLayout.forEach(dispose=>dispose());disposeLayout=[];
      const focused=container.contains(doc.activeElement) ? doc.activeElement : null;
      const focusedRule=focused?.closest?.('[data-offer-rule]')?.dataset.offerRule;
      const focusedSlot=focused?.dataset?.offerSlot;
      const scrollPositions=new Map(Array.from(container.querySelectorAll('[data-offer-module]'),section=>[section.dataset.offerModule,section.querySelector('.qb-offer-grid')?.scrollLeft || 0]));
      container.replaceChildren();
      const allCards=[];
      const gifts = OfferCore.createGiftReservation();
      // Allocate gifts before optional bundles, independently of visual order.
      const bundlesFirst = groups[0]?.kind === 'bundles';
      for (const {kind,module} of bundlesFirst ? [...groups].reverse() : groups) {
        const device=module.style[mediaQuery.matches?'mobile':'desktop'];
        const tiered=kind==='gifts' && device.layout.cardLayout==='tiered';
        if(inline && !tiered)continue;
        const section=element(doc,'section','qb-offer-section'); section.dataset.offerModule=kind;
        if(inline){section.dataset.tierGifts=String(quantity);section.dataset.showLockedInfo=String(module.display?.showLockedProductInfo===true);}
        const title=campaign.offerTitles?.[kind];
        if (!inline && typeof title==='string' && title.trim()) section.append(element(doc,'h4','qb-offer-heading',title));
        const grid=element(doc,'div',`qb-offer-grid${!inline && device.layout.mode==='carousel'?' qb-offer-carousel':''}`);
        grid.dataset.cardLayout=device.layout.cardLayout || (device.layout.columns===1?'stacked':device.layout.columns===2?'grid':'horizontal');
        const width=block.getBoundingClientRect?.().width || (mediaQuery.matches?332:700);
        for(const [key,value] of Object.entries({'border-color':device.colors?.border || '#dedede',background:device.colors?.background || '#ffffff',text:device.colors?.text || '#171717','title-color':device.colors?.title || device.colors?.text || (inline?'currentColor':'#171717'),'section-title-color':device.colors?.sectionTitle || device.colors?.text || '#171717','badge-text':device.colors?.badgeText || '#ffffff','badge-background':device.colors?.badgeBackground || '#171717'}))section.style.setProperty('--qb-offer-'+key,value);
        for(const field of ['price','comparePrice','savings','selectedBorder'])section.style.setProperty('--qb-offer-'+field+'-color',device.colors?.[field] || (field==='comparePrice'?'#777777':device.colors?.text || '#171717'));
        for(const [key,fallback] of [['lockedBackground','#eeeeee80'],['lockedText','#667085'],['lockedIcon','#667085']])section.style.setProperty('--qb-offer-'+key,device.colors?.[key] ?? fallback);
        section.style.setProperty('--qb-offer-lock-filter',module.display?.showLockedProductInfo?'none':`blur(${device.lock?.blurPx ?? 5}px)`);
        section.style.setProperty('--qb-offer-locked-content-opacity',module.display?.showLockedProductInfo?'1':'.5');
        section.style.setProperty('--qb-offer-badge-radius',`${device.badge?.radiusPx ?? 4}px`);
        section.style.setProperty('--qb-offer-card-radius',`${device.card?.radiusPx ?? 8}px`);
        for(const [key,field,size] of [['title','title',14],['section-title','sectionTitle',16],['badge','badge',11],['price','price',14],['comparePrice','comparePrice',12],['savings','savings',12]]){
          section.style.setProperty('--qb-offer-'+key+'-size',`${device.typography?.[field]?.sizePx || size}px`);
          section.style.setProperty('--qb-offer-'+key+'-weight',String(device.typography?.[field]?.weight || (['comparePrice','savings'].includes(field)?400:600)));
        }
        // Keep legacy overrides; otherwise bundles use the main variant treatment.
        section.style.setProperty('--qb-offer-variant-color',device.colors?.variant ?? device.colors?.text ?? (kind==='bundles'?'var(--qb-variant-value, #262626)':'#171717'));
        section.style.setProperty('--qb-offer-variant-size',device.typography?.variant?.sizePx !== undefined ? `${device.typography.variant.sizePx}px` : kind==='bundles'?'var(--qb-variant-value-size, 12px)':'13px');
        section.style.setProperty('--qb-offer-variant-weight',String(device.typography?.variant?.weight ?? (kind==='bundles'?'var(--qb-variant-value-weight, 700)':400)));
        section.style.setProperty('--qb-offer-eligible-background',device.colors?.eligibleBackground ?? '#ffffff');
        if(inline)section.style.setProperty('--qb-offer-tier-variant-color',device.colors?.variant ?? device.colors?.text ?? 'currentColor');
        const layout=['stacked','list','tiered'].includes(device.layout.cardLayout)?{...device.layout,columns:1}:device.layout;
        let effectiveColumns=OfferCore.effectiveOfferColumns(width,layout);
        grid.dataset.effectiveColumns=String(effectiveColumns);
        grid.style.setProperty('--qb-offer-columns',String(effectiveColumns));
        const selectionLayouts=[];
        grid.style.setProperty('--qb-offer-column-gap',`${device.layout.columnGapPx}px`);grid.style.setProperty('--qb-offer-row-gap',`${device.layout.rowGapPx}px`);
        grid.style.setProperty('--qb-offer-image-size',`${Math.min(200,device.image.sizePx)}px`);grid.style.setProperty('--qb-offer-image-radius',`${device.image.radiusPx}px`);
        const cards=module.items.filter(rule=>!inline || OfferCore.offerEligible(rule,campaign.tiers,quantity)).map(rule=>{
          const ref=trusted && entry.refs.find(r=>r.id===rule.productId);
          const actual=ref && native.products.get(rule.productId);
          const product=actual && actual.handle===ref.handle && ref.variantIds.length===new Set(ref.variantIds).size && rule.allowedVariantIds.every(id=>ref.variantIds.includes(id)) ? actual : null;
          const eligible=mainQualifies && OfferCore.offerEligible(rule,campaign.tiers,selectedQuantity);
          const choice=state.choices.get(rule.ruleId) || {selected:false,slots:[]}; state.choices.set(rule.ruleId,choice);
          if(choice.productId && choice.productId!==rule.productId)choice.slots=[];
          choice.productId=rule.productId;
          // Revisions can remove a configured variant. Preserve every still
          // whitelisted slot, reset only those whose identity became invalid.
          choice.slots=choice.slots.map(id=>rule.allowedVariantIds.includes(id)?id:undefined);
          const count=rule.quantity;
          const allowed=product?.variants.filter(v=>rule.allowedVariantIds.includes(v.id)) || [];
          const options=allowed.filter(v=>v.available!==false && (kind==='gifts' || gifts.hasSpare(v)));
          const renderable=Number.isSafeInteger(count) && count>0 && count<=100;
          const available=options.filter(v=>v.available===true);
          // Keep catalog order for the selector. Count unpriced stock when
          // checking shortages, but do not default to it over a usable SKU.
          const priced=available.filter(sellable);
          const candidates=priced.length===available.length?available:[...priced,...available.filter(v=>!sellable(v))];
          const selected=renderable?OfferCore.allocateOfferUnits(candidates,count,choice.slots,choice.latest):[];
          // A trusted product snapshot can omit deleted SKUs. A missing product
          // or explicit unknown availability still cannot establish a shortage.
          const insufficient=renderable && selected.length<count && !!product && product.variants.length>0 &&
            allowed.every(v=>v.available!==null);
          // Keep unknown metadata visible as unavailable, without quoting it.
          if(renderable && !selected.length && !insufficient) selected.push(...Array(count).fill(undefined));
          const currentTier=campaign.tiers.filter(t=>t.quantity<=selectedQuantity).sort((a,b)=>b.quantity-a.quantity)[0];
          const moneyTier=eligible?currentTier:OfferCore.offerUnlockTier(rule,campaign.tiers)||currentTier;
          let override=kind==='bundles'?OfferCore.offerMarketOverrideForTier(rule,moneyTier,campaign.marketId):campaign.marketId?rule.marketOverrides?.[campaign.marketId]:undefined;
          const needsRate=currency!==shopCurrency && rule.discountType!=='percentage' && rule.discountValue!==0;
          if(override?.mode==='auto_convert' && !needsRate)override=undefined;
          const converted=override!==null && (override===undefined ? !needsRate :
            override.mode==='specified_amount' && override.currencyCode===currency);
          let ready=!!product && renderable && selected.every(sellable) && converted;
          const cap=OfferCore.offerQuota(rule,campaign.tiers,mainProducts(selectedQuantity));
          const original=ready?selected.reduce((sum,v)=>sum+v.priceMinor,0):0;
          const savings=ready && eligible?selected.reduce((sum,v,i)=>sum+(i<cap?OfferCore.offerDiscountMinor(v.priceMinor,rule,override):0),0):0;
          const unlockTier=!eligible && mainQualifies && OfferCore.offerUnlockTier(rule,campaign.tiers);
          // Advertise the configured price at a reachable tier, while only
          // current eligibility can authorize quote savings and cart lines.
          const displayCap=eligible?cap:unlockTier?OfferCore.offerQuota(rule,campaign.tiers,mainProducts(unlockTier.quantity)):0;
          const displaySavings=ready?selected.reduce((sum,v,i)=>sum+(i<displayCap?OfferCore.offerDiscountMinor(v.priceMinor,rule,override):0),0):0;
          ready=ready && safeAmount(original) && safeAmount(savings) && safeAmount(original-savings) && safeAmount(displaySavings) && safeAmount(original-displaySavings);
          return {kind,module,rule,override,product,eligible,choice,count,options,selected,ready,original,savings,displaySavings,unlockTier,soldOut:insufficient,included:ready && eligible && (kind==='gifts' || choice.selected)};
        }).filter(c=>!c.soldOut && !(trusted && !c.product && entry.refs.some(ref=>ref.id===c.rule.productId && native.unpublished.get(ref.id)===ref.handle)));
        if(cards.length===0)continue;
        if(kind==='gifts')for(const c of cards)if(c.included)gifts.reserve(c.selected);
        section.hidden=(!inline && tiered) || (module.display?.hideUntilUnlocked===true && !cards.some(c=>c.eligible));
        if(section.hidden)section.style.display='none';
        if(kind==='bundles' && module.selectionMode==='single') {
          const candidates=cards.filter(c=>c.choice.selected && c.ready && c.eligible);
          const picked=candidates.sort((a,b)=>b.savings-a.savings || a.rule.displayOrder-b.rule.displayOrder)[0];
          cards.forEach(c=>{c.included=c===picked;});
        }
        for(const c of cards) {
          const {rule,choice}=c;
          const display=module.display || {};
          const showImage=display.showImage ?? rule.showImage, labelPosition=inline?'below_title':display.labelPosition ?? rule.labelPosition;
          const card=element(doc,'article','qb-offer-card');card.dataset.offerRule=rule.ruleId;card.dataset.offerRole=kind==='gifts'?'gift':'bundle';card.dataset.included=String(c.included);
          card.dataset.locked=String(!c.eligible);
          if(!c.eligible && display.hideUntilUnlocked)card.style.display="none";
          const referenceOriginal=kind==='gifts' && c.ready?OfferCore.giftOriginalTotalMinor(c.selected):undefined;
          const giftLabelParts=kind==='gifts'?OfferCore.formatGiftLabelParts(rule.label,
            safeAmount(referenceOriginal)?moneyMinor(referenceOriginal,currency,locale):undefined,
            c.ready?moneyMinor(c.original,currency,locale):undefined,
            copy('widget.gifts.discount_text',/^zh-(hant|tw)/i.test(locale)?'優惠':locale.toLowerCase().startsWith('zh')?'优惠':'FREE')):null;
          const badge=giftLabelParts?giftLabelParts.map(part=>part.text).join(''):OfferCore.formatBundleLabel(rule.label,
            copy('widget.bundles.discount_text',/^zh-(hant|tw)/i.test(locale)?'優惠':locale.toLowerCase().startsWith('zh')?'优惠':'Save'),
            c.ready?moneyMinor(c.displaySavings,currency,locale):undefined,
            c.ready?(rule.discountType==='percentage'?new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:2}).format(rule.discountValue/10000):moneyMinor(c.override?.mode==='specified_amount'?c.override.amountMinor:rule.discountValue,currency,locale)):undefined);
          const badgeElement=className=>{
            const node=element(doc,'span',className);
            if(giftLabelParts)for(const part of giftLabelParts)node.append(part.strikethrough
              ?element(doc,'del','qb-offer-label-price',part.text):doc.createTextNode(part.text));
            else node.textContent=badge;
            return node;
          };
          const lockBadge=kind==='gifts' && !c.eligible && labelPosition==='below_title'?badge:'';
          if(badge && labelPosition==='corner')card.append(badgeElement('qb-badge qb-offer-label'));
          const image=c.selected[0]?.image || c.product?.image;
          const content=element(doc,'div',kind==='gifts'?'qb-offer-content':'qb-offer-product');
          const description=kind==='gifts'?content:element(doc,'div','qb-offer-description');
          const imageParent=kind==='gifts'?card:content;
          card.dataset.hasImage=String(!!(showImage && image));
          if(showImage && image){const img=element(doc,'img','qb-offer-image');img.src=image;img.alt='';imageParent.append(img);}
          const productTitle=element(doc,'strong','qb-offer-title',c.product?.title || copy('widget.offer_unavailable','Unavailable'));
          description.append(productTitle);
          if(badge && !lockBadge && labelPosition==='below_title')description.append(badgeElement('qb-badge qb-offer-label-below'));
          if(kind==='bundles')content.append(description);
          const tier=c.unlockTier;
          let topLine;
          if(kind==='bundles') {
            topLine=element(doc,'div','qb-offer-topline');topLine.dataset.hasSavings=String(module.display?.showSavings !== false && c.displaySavings>0);
            const label=element(doc,'label','qb-offer-select');
            const toggle=element(doc,'input');toggle.type='checkbox';toggle.dataset.offerSelect='';toggle.checked=c.included;
            toggle.setAttribute('aria-label',c.product?.title || copy('widget.offer_select','Select'));
            toggle.disabled=!c.ready || !c.eligible;
            const changeSelection=selected=>{
              if(toggle.disabled)return;
              if(module.selectionMode==='single' && selected)cards.forEach(other=>other.choice.selected=false);
              choice.selected=selected;
              rerender();
            };
            toggle.addEventListener('change',()=>changeSelection(toggle.checked));
            toggle.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();changeSelection(!c.included);}});
            card.addEventListener('click',event=>{
              if(event.target.closest?.('select,option,input,button,label,a'))return;
              changeSelection(!c.included);
            });
            card.addEventListener('keydown',event=>{
              if(effectiveColumns>1 || event.target!==card || !['Enter',' '].includes(event.key))return;
              event.preventDefault();changeSelection(!c.included);
            });
            selectionLayouts.push(()=>{
              const multiple=effectiveColumns>1;
              label.dataset.visuallyHidden='true';
              if(multiple){if(topLine.parentNode!==card)card.append(topLine);}
              else {
                const next=Array.from(description.children).find(child=>!child.matches('.qb-offer-title,.qb-offer-label-below,.qb-offer-topline')) || null;
                if(topLine.parentNode!==description || topLine.nextSibling!==next)description.insertBefore(topLine,next);
              }
              card.setAttribute('aria-label',c.product?.title || copy('widget.offer_select','Select'));
              if(multiple){topLine.prepend(label);card.setAttribute('role','group');card.removeAttribute('tabindex');card.removeAttribute('aria-checked');card.removeAttribute('aria-disabled');}
              else {label.remove();card.setAttribute('role','checkbox');card.setAttribute('tabindex','0');card.setAttribute('aria-checked',String(c.included));card.setAttribute('aria-disabled',String(toggle.disabled));}
            });
            label.append(toggle);topLine.append(label);card.append(topLine);
          }
          card.append(content);
          if(!c.ready)description.append(element(doc,'span','qb-offer-state',copy('widget.offer_unavailable','Unavailable')));
          if(c.ready){
            if(kind==='bundles') {
              const prices=element(doc,'div','qb-offer-prices');
              const currentPrices=element(doc,'div','qb-offer-current-prices');
              currentPrices.append(element(doc,'b','',moneyMinor(c.original-c.displaySavings,currency,locale)));
              if(c.displaySavings>0 && module.display?.showSavings !== false)currentPrices.append(element(doc,'span','qb-offer-savings',copy('widget.tier_savings_badge','Save {saving_amount}',{saving_amount:moneyMinor(c.displaySavings,currency,locale)})));
              prices.append(currentPrices);
              if(c.displaySavings>0)prices.append(element(doc,'del','',moneyMinor(c.original,currency,locale)));
              topLine.append(prices);
            }
          }
          if(c.selected.length && c.options.length===1) {
            const value=element(doc,'span','qb-offer-variant qb-offer-variant-value',c.options[0].title);
            value.dataset.offerVariantValue='';description.append(value);
          } else if(c.eligible && (kind==='gifts' || c.included) && c.selected.length && c.options.length)c.selected.forEach((v,i)=>{const select=element(doc,'select','qb-select qb-offer-variant');select.dataset.offerSlot=String(i);select.disabled=!c.eligible;select.setAttribute('aria-label',`${copy('widget.choose_option','Choose an option')} ${i+1}`);if(!v){const placeholder=element(doc,'option','',copy('widget.choose_option','Choose an option'));placeholder.value='';select.append(placeholder);}for(const option of c.options){const node=element(doc,'option','',option.title);node.value=option.id;node.selected=v?.id===option.id;node.disabled=!sellable(option);select.append(node);}select.addEventListener('change',()=>{
              if(!c.options.some(option=>option.id===select.value && sellable(option))){rerender();return;}
              choice.latest=i;choice.slots[i]=select.value;if(inline){const tier=campaign.tiers.find(t=>t.quantity===quantity);if(tier)chooseTier(tier);}else rerender();});const field=element(doc,'div','qb-offer-variant-field');field.append(select);description.append(field);});
          if(!c.eligible){
            const overlay=element(doc,'button','qb-offer-lock');overlay.type='button';overlay.disabled=!tier;
            overlay.setAttribute('aria-label',tier?copy('widget.offer_unlock','Unlock with {quantity} items',{quantity:tier.quantity}):copy('widget.offer_unavailable','Unavailable'));
            const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 48 56');icon.setAttribute('aria-hidden','true');
            const shackle=doc.createElementNS('http://www.w3.org/2000/svg','path');shackle.setAttribute('d','M12 23V15a12 12 0 0 1 24 0v8');shackle.setAttribute('fill','none');shackle.setAttribute('stroke','currentColor');shackle.setAttribute('stroke-width','5');
            const body=doc.createElementNS('http://www.w3.org/2000/svg','path');body.setAttribute('d','M7 22h34a4 4 0 0 1 4 4v26a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V26a4 4 0 0 1 4-4Z M24 30a4.5 4.5 0 0 0-2.5 8.24L19.5 45h9l-2-6.76A4.5 4.5 0 0 0 24 30Z');body.setAttribute('fill','currentColor');body.setAttribute('fill-rule','evenodd');icon.append(shackle,body);
            overlay.append(icon);
            if(lockBadge){const label=badgeElement('qb-offer-label-below qb-offer-lock-badge');label.dataset.offerLockBadge='';overlay.append(label);}
            overlay.addEventListener('click',()=>{if(overlay.disabled)return;if(kind==='bundles'){if(module.selectionMode==='single')cards.forEach(other=>other.choice.selected=false);choice.selected=true;}chooseTier(inline ? campaign.tiers.find(candidate=>candidate.quantity===quantity) || tier : tier);});
            card.append(overlay);
          }
          if(inline)card.addEventListener('click',event=>{if((!c.eligible && !(display.showLockedProductInfo && tier)) || event.target.closest?.('select,option,input,button,label,a'))return;const targetTier=campaign.tiers.find(t=>t.quantity===quantity);if(targetTier)chooseTier(targetTier);});
          grid.append(card);
        }
        const carousel=!inline && device.layout.mode==='carousel';
        const navButtons=[];
        const rtl=()=>scope.getComputedStyle?.(grid).direction==='rtl';
        const updateBounds=()=>{const position=rtl()?-grid.scrollLeft:grid.scrollLeft;navButtons.forEach((button,index)=>{button.disabled=index===0 ? !(position>1) : !(position+grid.clientWidth<grid.scrollWidth-1);button.hidden=button.disabled;});};
        const measureLayout=()=>{
          if(carousel && grid.getBoundingClientRect && doc.documentElement?.clientWidth) {
            const rect=grid.getBoundingClientRect();
            const left=Math.max(0,Math.min(14,rect.left));
            const right=Math.max(0,Math.min(14,doc.documentElement.clientWidth-rect.right));
            list.style.setProperty('--qb-nav-start',-(rtl()?right:left)+'px');
            list.style.setProperty('--qb-nav-end',-(rtl()?left:right)+'px');
          }
          const actualWidth=grid.clientWidth || block.getBoundingClientRect?.().width || width;
          effectiveColumns=OfferCore.effectiveOfferColumns(actualWidth,layout);
          grid.dataset.effectiveColumns=String(effectiveColumns);
          grid.style.setProperty('--qb-offer-columns',String(effectiveColumns));
          selectionLayouts.forEach(update=>update());
          const badgeHeight=Math.max(0,...Array.from(grid.querySelectorAll('.qb-offer-label'),badge=>badge.getBoundingClientRect?.().height || 0));
          if(badgeHeight)grid.style.setProperty('--qb-offer-badge-clearance',`${Math.ceil(badgeHeight/2)+2}px`);
          updateBounds();
        };
        const reveal=target=>{
          if(!carousel)return;
          const card=target.closest?.('[data-offer-rule]');
          if(!card || !grid.getBoundingClientRect || !card.getBoundingClientRect)return;
          const a=card.getBoundingClientRect(),b=grid.getBoundingClientRect();
          const left=a.left<b.left?a.left-b.left:a.right>b.right?a.right-b.right:0;
          if(left)grid.scrollBy?.({left,behavior:'instant'});
        };
        if(carousel)grid.tabIndex=0;
        let revealTimer;
        const cancelReveal=()=>clearTimeout(revealTimer);disposeLayout.push(cancelReveal);
        const scheduleReveal=target=>{cancelReveal();revealTimer=setTimeout(()=>{if(grid.isConnected && doc.activeElement===target)reveal(target);},350);};
        grid.addEventListener('keydown',event=>{if(carousel && ['ArrowLeft','ArrowRight'].includes(event.key)){if(event.target===grid){event.preventDefault();grid.scrollBy?.({left:(event.key==='ArrowRight'?1:-1)*Math.max(220,grid.clientWidth || width),behavior:'smooth'});}else scheduleReveal(event.target);}});
        grid.addEventListener('keyup',event=>{if(event.target!==grid && ['ArrowLeft','ArrowRight'].includes(event.key))scheduleReveal(event.target);});
        for(const name of ['pointerdown','touchstart','wheel'])grid.addEventListener(name,cancelReveal,{passive:true});
        grid.addEventListener('focusin',event=>reveal(event.target));
        grid.addEventListener('scroll',updateBounds);
        const list=element(doc,'div','qb-offer-list');
        list.append(grid);
        if(carousel){
          const nav=element(doc,'div','qb-offer-nav');
          for(const [label,direction] of [[copy('widget.offer_previous','Previous'),-1],[copy('widget.offer_next','Next'),1]]){
            const b=element(doc,'button');b.type='button';b.disabled=true;b.hidden=true;b.setAttribute('aria-label',label);
            const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg');
            for(const [name,value] of Object.entries({width:'16',height:'16',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))icon.setAttribute(name,value);
            const path=doc.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',direction<0?'m15 18-6-6 6-6':'m9 18 6-6-6-6');icon.append(path);b.append(icon);
            b.addEventListener('click',()=>grid.scrollBy?.({left:direction*(rtl()?-1:1)*Math.max(220,grid.clientWidth || width),behavior:'smooth'}));nav.append(b);navButtons.push(b);
          }
          list.append(nav);
        }
        section.append(list);
        if(bundlesFirst && kind==='bundles')container.prepend(section);
        else container.append(section);
        grid.scrollLeft=scrollPositions.get(kind) || 0;measureLayout();
        // Initial render can precede mounting the offers container. Recheck
        // actual geometry after mount, then track resizing and badge wrapping.
        const layoutTimer=setTimeout(measureLayout,0);disposeLayout.push(()=>clearTimeout(layoutTimer));
        if(typeof scope.ResizeObserver==='function'){const observer=new scope.ResizeObserver(measureLayout);observer.observe(grid);for(const badge of grid.querySelectorAll('.qb-offer-label'))observer.observe(badge);disposeLayout.push(()=>observer.disconnect());}
        if(bundlesFirst && kind==='bundles')allCards.unshift(...cards);
        else allCards.push(...cards);
      }
      const sections=Array.from(container.querySelectorAll('[data-offer-module]'));
      container.hidden=sections.every(section=>section.hidden);
      container.style.display=container.hidden?'none':'';
      const included=allCards.filter(c=>c.included);
      const original=included.reduce((n,c)=>n+c.original,0),savings=included.reduce((n,c)=>n+c.savings,0),count=included.reduce((n,c)=>n+c.count,0);
      const safe=[original,savings,count,original-savings].every(safeAmount);
      quote={original:safe?original:0,savings:safe?savings:0,discounted:safe?original-savings:0,quantity:safe?count:0,safe,lines:safe?included.flatMap(c=>c.selected.map((v,i)=>({id:v.id,inventoryLimit:v.inventoryLimit,quantity:1,role:c.kind==='gifts'?'gift':'bundle',ruleId:c.rule.ruleId,productId:c.rule.productId,handle:c.product.handle,title:c.product.title,variantTitle:v.title,priceMinor:v.priceMinor,discountedMinor:v.priceMinor-(i<OfferCore.offerQuota(c.rule,campaign.tiers,mainProducts(selectedQuantity))?OfferCore.offerDiscountMinor(v.priceMinor,c.rule,c.override):0)}))):[]};
      if(!safe){invalidate();container.append(element(doc,'p','qb-offer-unavailable',copy('widget.offer_unavailable','Unavailable')));}
      if(focusedRule)for(const input of container.querySelectorAll('[data-offer-select],[data-offer-slot]'))if(input.closest('[data-offer-rule]')?.dataset.offerRule===focusedRule && (focusedSlot===undefined ? input.hasAttribute('data-offer-select') : input.dataset.offerSlot===focusedSlot))input.focus({preventScroll:true});
      if(focusedRule && focusedSlot===undefined)for(const card of container.querySelectorAll('[data-offer-rule][role="checkbox"]'))if(card.dataset.offerRule===focusedRule)card.focus?.({preventScroll:true});
      return quote;
    }
    return {container,render,invalidate,dispose(){disposeLayout.forEach(dispose=>dispose());disposeLayout=[];},get quote(){return quote;},hasModules:groups.length>0,enabled:groups.length>0 && trusted};
  }

  // END GENERATED OFFERS

  // Object property order is not part of the public campaign contract.
  function stableData(value) {
    return JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key,item[key]])) : item);
  }
  function purchaseRules(envelope) {
    const {campaign, nextChangeAt, ...protocol} = envelope;
    const {copy, widgetTitle, offerTitles, widget, revision, tiers, gifts, bundles, offerModuleOrder, ...identity} = campaign;
    const moduleRules = module => {
      if (!module) return module;
      const {style, display, items, ...rules} = module;
      if (!Array.isArray(items)) return {...rules, items};
      return {...rules, items:items.map(({label,labelPosition,showImage,...item}) => item)};
    };
    const selection = config => config && [config.defaultSelection, config.allowMixedVariants, config.showSelectors];
    return stableData({protocol,identity,tiers:tiers.map(({label,subtitle,tag,...tier})=>tier),
      desktop:selection(widget?.variants),mobile:selection(widget?.mobile?.variants),
      gifts:moduleRules(gifts),bundles:moduleRules(bundles)});
  }

  // A boundary can pass while the response is in flight. Only retry reads,
  // and bound the work even if the server clock is behind the storefront.
  const boundaryBackoff = [200, 800];
  const retryableCampaignRead = error => !error?.status || error.status >= 500 ||
    error.status === 429 || (error.status === 409 && error.code === 'STALE_REVISION');
  function campaignRetryDelay(header) {
    const value = header?.trim() || '';
    const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
    return Number.isFinite(ms) ? Math.max(1000, ms) : 60000;
  }
  const missedBoundary = data => Date.parse(data?.nextChangeAt) <= Date.now()
    || Date.parse(data?.campaign?.endsAt) <= Date.now();

  async function mountBlock(block, fetcher = scope.fetch, lifecycle = {}, refreshed, attempt = 0) {
    if (!block.matches(blockSelector)) return;
    const hideBlock = () => { if (lifecycle.disposed) return; block.replaceChildren(); block.setAttribute('hidden', ''); };
    if (block.dataset.productAvailable === 'false') { hideBlock(); return; }
    const shop = (block.dataset.shop || '').replace(/\.myshopline\.com$/i, '');
    const shopId = block.dataset.themeVersion === '2.1' ? (block.dataset.shopId || '') : '';
    const productId = block.dataset.productId || '';
    let origin;
    try {
      origin = new URL(APP_ORIGIN);
      if (origin.pathname !== '/' || origin.search || origin.hash) return;
    } catch (_) { return; }
    if ((!/^[a-z0-9][a-z0-9-]{0,127}$/i.test(shop) && !/^\d{1,64}$/.test(shopId)) || !/^[a-z0-9][a-z0-9_-]{0,127}$/i.test(productId)) return;
    const contextKey = offerContext(block);
    let saved = offerBlockState.get(block);
    if (saved && saved.context !== contextKey) {
      saved.generation++;
      saved.cleanup?.();
      block.hidden = true;
      const marker = block.querySelector(':scope > ' + catalogSelector);
      if (!marker || offerContext(marker) !== contextKey) return;
      saved = null;
    }
    if (!saved || (lifecycle.marker && saved.marker !== lifecycle.marker)) {
      // An in-flight add settles against this object. Preserve it on same-product
      // refresh, but re-read every native value and reset variant selections.
      saved ??= { generation: 0, context: contextKey };
      Object.assign(saved, {
        catalog: readCatalog(block), collections: readCollections(block), native: readNativeOffers(block),
        copy: Object.fromEntries(Array.from(block.querySelectorAll('[data-qb-copy]'), node => [node.dataset.qbCopy, node.textContent?.trim() || ''])),
        choices: new Map(), buyerSlots: new Map(), marker: lifecycle.marker,
      });
      offerBlockState.set(block, saved);
    }
    const generation = ++saved.generation;
    const current = () => !lifecycle.disposed && saved.generation === generation && block.matches(blockSelector) && offerContext(block) === contextKey;
    const catalog = saved.catalog;
    if (!catalog.variants.length) return;
    const locale = normalizeLocale(block.dataset.locale);
    const doc = block.ownerDocument;
    // Even a page opened before a campaign starts needs a way to recover on return.
    // Keep the native catalog, but dispose the old UI and never poll a hidden page.
    const waitForCampaign = (nextStart, retry = false, cooldown = 0) => {
      const retryAfter = Date.now() + cooldown;
      if (retry) nextStart = attempt < boundaryBackoff.length ? Math.max(retryAfter, Date.now() + boundaryBackoff[attempt]) : NaN;
      let timer;
      if (!current()) return;
      lifecycle.cleanup?.();
      hideBlock();
      const resume = event => {
        if (!current() || !block.isConnected || saved.transaction || doc.visibilityState === 'hidden' || (cooldown && Date.now() < retryAfter)
          || (event?.type === 'pageshow' && !event.persisted)) return;
        lifecycle.cleanup?.();
        void mountBlock(block,fetcher,lifecycle,undefined,!event && retry ? attempt + 1 : 0);
      };
      const listen = () => {
        doc.addEventListener?.('visibilitychange',resume);
        scope.addEventListener?.('pageshow',resume);
      };
      const wake = () => {
        if (!current() || !Number.isFinite(nextStart)) return;
        const delay = nextStart - Date.now();
        if (delay <= 0) resume();
        else if (typeof setTimeout === 'function') timer = setTimeout(wake, Math.min(2147483647,delay));
      };
      lifecycle.cleanup = saved.cleanup = () => {
        if (timer !== undefined) clearTimeout(timer);
        doc.removeEventListener?.('visibilitychange',resume);
        scope.removeEventListener?.('pageshow',resume);
      };
      lifecycle.resume = () => { listen(); resume(); };
      saved.render = undefined;
      // Verification can retire a campaign during a cart operation.
      saved.scheduleExpiry = () => {
        if (timer !== undefined) clearTimeout(timer);
        wake();
      };
      listen();
      wake();
    };
    let campaign, envelope, readCampaign;
    try {
      const url = new URL('/public/quantity-breaks/campaign', origin);
      if (shopId) {
        url.searchParams.set('shopId', shopId);
        url.searchParams.set('themeVersion', '2.1');
      } else url.searchParams.set('shop', shop);
      url.searchParams.set('productId', productId);
      url.searchParams.set('locale', locale);
      if (block.dataset.offerNative === '1') url.searchParams.set('clientFeatures','gift-bundles-v1');
      const countryCode = String(block.dataset.countryCode || '').trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(countryCode)) url.searchParams.set('countryCode', countryCode);
      const collections = saved.collections;
      const init = { method: 'GET', headers: { Accept: 'application/json' }, credentials: 'omit' };
      if (collections) {
        // A simple CORS form POST avoids long URLs and extra preflight round trips.
        url.searchParams.set('collectionIds', collections.ids.join(','));
        url.searchParams.set('collectionsComplete', String(collections.complete));
        url.searchParams.set('collectionCount', String(collections.count));
        init.method = 'POST';
        init.headers['Content-Type'] = 'application/x-www-form-urlencoded';
        init.body = url.searchParams.toString();
        url.search = '';
      }
      const requestKey = contextKey + url.href + (init.body || '');
      readCampaign = () => {
        let pending = campaignRequests.get(requestKey);
        if (!pending) {
          pending = boundedCartRequest(async signal => {
            const response = await fetcher(url.href, signal ? {...init,signal} : init);
            if (response.status === 404) {
              // Accept older empty 404 bodies. Never take a campaign from a 404.
              try { return {nextChangeAt:(await response.json())?.nextChangeAt}; }
              catch { return null; }
            }
            if (!response.ok) {
              const error = Object.assign(Error('Campaign unavailable'), { status: response.status });
              if (response.status === 409) {
                try { error.code = (await response.json())?.code; } catch { /* Unknown conflicts stay hidden. */ }
              }
              if (response.status === 429) error.cooldown = campaignRetryDelay(response.headers?.get('Retry-After'));
              throw error;
            }
            const data = await response.json();
            if (!Array.isArray(data?.campaign?.tiers) || !data.campaign.tiers.length) throw Error('Invalid campaign');
            return data;
          });
          campaignRequests.set(requestKey,pending);
          const release = () => { if (campaignRequests.get(requestKey) === pending) campaignRequests.delete(requestKey); };
          pending.then(release,release);
        }
        return pending;
      };
      envelope = refreshed || await readCampaign();
      if (!current()) return;
      campaign = envelope?.campaign;
      if (missedBoundary(envelope)) { waitForCampaign(undefined,true); return; }
      if (!campaign) { waitForCampaign(Date.parse(envelope?.nextChangeAt)); return; }
    } catch (error) {
      waitForCampaign(undefined, retryableCampaignRead(error), error?.cooldown);
      return;
    }
    if (lifecycle.disposed) return;
    saved.cleanup?.();
    const firstAvailable = catalog.variants.find(isSellableVariant) || catalog.variants[0];
    const currency = block.dataset.currency || block.dataset.shopCurrency;
    const shopCurrency = block.dataset.shopCurrency || currency;
    const desktopConfig = mergeWidgetConfig(campaign.widget);
    const mobileConfig = mergeWidgetConfig(desktopConfig.mobile, desktopConfig);
    const mediaQuery = typeof scope.matchMedia === 'function'
      ? scope.matchMedia('(max-width: 750px)')
      : { matches: false, addEventListener() {}, addListener() {} };
    const activeConfig = () => mediaQuery.matches ? mobileConfig : desktopConfig;
    const staticCopy = saved.copy;
    const copy = (key, fallback, variables = {}) => {
      const translated = campaign.copy?.[key];
      if (['widget.tier_discount_text','widget.bundles.discount_text','widget.gifts.discount_text','widget.gifts.cart_label','widget.bundles.cart_label','widget.gift_property_label','widget.gift_property_value'].includes(key) && typeof translated === 'string' && !translated.trim()) return '';
      const template = typeof translated === 'string' && translated.trim() ? translated : staticCopy[key] || fallback;
      if (key === 'widget.tier_items' && template === '{quantity} items' && variables.quantity === 1) return '1 item';
      return template.replace(/\{([a-z_]+)\}/g, (match, name) => Object.prototype.hasOwnProperty.call(variables, name) ? String(variables[name]) : match);
    };
    let selections, partials;
    // Carry only deliberate choices through a refresh, never old automatic defaults.
    const buyerSlots = saved.buyerSlots;
    let adding = false;
    const countdownExpired = campaign.tiers.some(tier => tier.countdown?.enabled && tier.countdown.endsAt && Number.isFinite(Date.parse(tier.countdown.endsAt)) && Date.parse(tier.countdown.endsAt) <= Date.now());
    if (countdownExpired) { hideBlock(); return; }
    campaign.tiers=campaign.tiers.filter(tier=>Number.isSafeInteger(tier.quantity) && tier.quantity>0);
    if (!campaign.tiers.length) { hideBlock(); return; }
    const revealedScratchGroups = new Set();
    const scratchGroupFor = (index) => {
      const tier = campaign.tiers[index];
      if (!tier?.scratchCard?.enabled) return null;
      let start = index;
      while (start > 0 && campaign.tiers[start - 1]?.scratchCard?.enabled) start -= 1;
      let end = index;
      while (end + 1 < campaign.tiers.length && campaign.tiers[end + 1]?.scratchCard?.enabled) end += 1;
      return { key: `${campaign.tiers[start]?.tierId || start}|${campaign.tiers[end]?.tierId || end}`, start, end };
    };
    let selectedTier = campaign.tiers.find(tier=>tier.tierId===saved.tierId) || campaign.tiers.find((tier) => tier.recommended) || campaign.tiers[0];
    // A presentation capacity, not a campaign/checkout quantity cap. Huge tiers
    // stay visible at their exact quantity and unavailable until representable.
    const pageSize = 100, capacity = 10000;
    const maxQuantity = Math.max(0, ...campaign.tiers.map(tier => tier.quantity <= capacity ? tier.quantity : 0));
    const multiple = catalog.variants.filter(isSellableVariant).length > 1;
    let manual, needsSelectors;
    function applyDefaults() {
      const config = activeConfig().variants;
      manual = config?.defaultSelection === 'none' &&
        (multiple || ((manual || config?.showSelectors !== false) && catalog.optionNames.length > 0));
      ({ selections, partials } = allocateTier(selectedTier.quantity));
      needsSelectors = manual || partials.some(Boolean) ||
        validateSelections(selections, catalog.variants).reason === 'unavailable';
    }
    // Each quote must use the same allocation as selecting that tier.
    function allocateTier(quantity) {
      const config = activeConfig().variants;
      const mixed = config?.allowMixedVariants !== false;
      const candidates = catalog.variants.filter(isSellableVariant);
      const shared = buyerSlots.get(0) ?? buyerSlots.values().next().value;
      const used = new Map();
      const reserve = id => used.set(id, (used.get(id) || 0) + 1);
      const remaining = v => (used.get(v.id) || 0) < v.suggestedUnits;
      const visibleCount = quantity <= capacity ? quantity : 0;
      const selections = [], partials = [];
      // Explicit choices anywhere in this tier take priority over automatic slots.
      // Remember larger tiers without reserving their hidden units.
      for (let i = 0; i < visibleCount; i++) {
        const choice = mixed ? buyerSlots.get(i) : shared;
        selections[i] = choice?.id ?? null;
        partials[i] = choice?.partial ?? null;
        if (selections[i]) reserve(selections[i]);
      }
      if (manual) return { selections, partials };
      // Complete only compatible partial choices. Keep the original input in
      // buyerSlots so returning to manual mode never confirms unchosen options.
      const pending = [];
      for (let i = 0; i < visibleCount; i++) {
        if (partials[i]) pending.push({ i, options: candidates.filter(v => matches(v, partials[i])) });
      }
      // Find a capacity-respecting assignment. Re-route only partial choices,
      // never completed ones, even when two slots have equally many options.
      const owners = new Map();
      for (const slot of pending.sort((a,b) => a.options.length - b.options.length)) {
        const queue = [slot], parents = new Map();
        let free;
        for (let n = 0; n < queue.length && !free; n++) {
          for (const v of queue[n].options) {
            if (parents.has(v.id)) continue;
            parents.set(v.id, queue[n]);
            if (remaining(v)) { free = v.id; break; }
            for (const owner of owners.get(v.id) || []) queue.push(owner);
          }
        }
        if (!free) continue;
        reserve(free);
        while (free) {
          const owner = parents.get(free);
          const previous = selections[owner.i];
          if (previous) owners.get(previous).delete(owner);
          if (!owners.has(free)) owners.set(free, new Set());
          owners.get(free).add(owner);
          selections[owner.i] = free;
          partials[owner.i] = null;
          free = previous;
        }
      }
      // Keep over-limit selections editable and let quantity validation explain the shortage.
      for (const {i, options} of pending) if (!selections[i] && options.length) {
        selections[i] = options[0].id;
        partials[i] = null;
        reserve(selections[i]);
      }
      let cursor = 0;
      for (let i = 0; i < visibleCount; i++) {
        if (selections[i] || partials[i]) continue;
        while (mixed && cursor < candidates.length && !remaining(candidates[cursor])) cursor++;
        selections[i] = (candidates[cursor] || firstAvailable).id;
        reserve(selections[i]);
      }
      return { selections, partials };
    }
    applyDefaults();
    const canChoose = () => catalog.optionNames.length > 0 &&
      (activeConfig().variants?.showSelectors !== false || needsSelectors);
    let page = 0;
    // Use the theme language as a default, independently of the merchant's dropdown wording.
    const optionPrompt = staticCopy['widget.choose_option'];
    const progressTemplate = /^(zh|ja)\b/i.test(locale)
      ? `${optionPrompt || 'Select options'}（{selected_quantity}/{quantity}）`
      : `${/^en\b/i.test(locale) ? 'Select options' : optionPrompt || 'Select options'} ({selected_quantity}/{quantity})`;
    block.replaceChildren();
    block.removeAttribute('hidden');
    applyWidgetTokens(block, desktopConfig, mobileConfig);
    // A saved empty title intentionally hides the heading; missing copy uses the theme locale.
    const title = typeof campaign.copy?.['widget.title'] === 'string'
      ? campaign.copy['widget.title'].trim()
      : (typeof campaign.widgetTitle === 'string' && campaign.widgetTitle.trim()) || copy('widget.title', 'Bundle & save');
    const heading = title ? element(doc, 'h3', 'qb-heading', title) : null;
    const choices = element(doc, 'div', `qb-tiers qb-layout-${desktopConfig.layout || 'stacked'} qb-layout-${mobileConfig.layout || desktopConfig.layout || 'stacked'}`);
    choices.dataset.badgePosition = desktopConfig.badgePosition || 'corner';
    choices.dataset.desktopBadgePosition = desktopConfig.badgePosition || 'corner';
    choices.dataset.mobileBadgePosition = mobileConfig.badgePosition || desktopConfig.badgePosition || 'corner';
    const summary = element(doc, 'div', 'qb-summary');
    const lineItems = element(doc, 'div', 'qb-summary-lines');
    const originalRow = element(doc, 'div', 'qb-summary-row');
    const originalAmount = element(doc, 'strong', 'qb-original');
    originalRow.append(element(doc, 'span', '', copy('widget.original', 'Original')), originalAmount);
    const savingsRow = element(doc, 'div', 'qb-summary-row qb-savings');
    const savingsAmount = element(doc, 'strong', 'qb-savings-amount');
    savingsRow.append(element(doc, 'span', '', copy('widget.savings', 'Estimated savings')), savingsAmount);
    const totalRow = element(doc, 'div', 'qb-summary-row');
    const total = element(doc, 'strong', 'qb-total');
    total.dataset.bundleTotal = '';
    totalRow.append(element(doc, 'span', '', copy('widget.total', 'Discounted subtotal')), total);
    summary.append(lineItems, originalRow, savingsRow, totalRow);
    const button = element(doc, 'button', 'qb-add');
    button.type = 'button';
    button.dataset.addBundle = '';
    const buttonLabel = element(doc, 'span');
    const rotator = element(doc, 'div', 'loading--rotator');
    rotator.hidden = true;
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [name, value] of Object.entries({ 'aria-hidden': 'true', focusable: 'false', class: 'icon', width: '20', height: '20', viewBox: '0 0 20 20', fill: 'none' })) svg.setAttribute(name, value);
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    for (const [name, value] of Object.entries({ d: 'M18.3332 9.99935C18.3332 14.6017 14.6022 18.3327 9.99984 18.3327C5.39746 18.3327 1.6665 14.6017 1.6665 9.99935C1.6665 5.39698 5.39746 1.66602 9.99984 1.66602', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linecap': 'round' })) path.setAttribute(name, value);
    svg.append(path);
    rotator.append(svg);
    button.append(buttonLabel, rotator);
    const status = element(doc, 'p', 'qb-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const checkoutNote = element(doc, 'p', 'qb-checkout-note');
    checkoutNote.hidden = true;
    summary.append(checkoutNote);
    if (heading) block.append(heading);
    const countdownTier = campaign.tiers.find(tier => tier.countdown?.enabled && tier.countdown.endsAt);
    if (countdownTier?.countdown?.endsAt) {
      const remaining = Math.max(0, Date.parse(countdownTier.countdown.endsAt) - Date.now());
      const totalSeconds = Math.floor(remaining / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      const time = `${days}d ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
      const countdownTemplate = copy('widget.countdown_label', 'Offer ends in {time}', { time: '__QB_COUNTDOWN_TIME__' });
      const countdownRendered = countdownTemplate.replace('__QB_COUNTDOWN_TIME__', time);
      const countdownIndex = countdownRendered.indexOf(time);
      const countdownTitle = countdownIndex >= 0 ? countdownRendered.slice(0, countdownIndex).trim() : countdownRendered;
      const countdownTime = countdownIndex >= 0 ? countdownRendered.slice(countdownIndex, countdownIndex + time.length) : time;
      const countdown = element(doc, 'div', 'qb-tier-countdown');
      countdown.append(element(doc, 'span', 'qb-tier-countdown-title', countdownTitle), element(doc, 'strong', 'qb-tier-countdown-time', countdownTime));
      const countdownStyle = countdownTier.countdown.style?.[mediaQuery.matches ? 'mobile' : 'desktop'] || {};
      countdown.style.setProperty('--qb-engagement-bg', countdownStyle.backgroundColor || '#f1f5f3');
      countdown.style.setProperty('--qb-engagement-radius', `${Number(countdownStyle.radiusPx) >= 0 ? Number(countdownStyle.radiusPx) : 8}px`);
      const countdownTitleStyle = countdownStyle.title || { color: countdownStyle.textColor || '#171717', fontSize: 13, fontWeight: 600 };
      const countdownTimeStyle = countdownStyle.time || { color: countdownStyle.textColor || '#171717', fontSize: 16, fontWeight: 700 };
      countdown.style.setProperty('--qb-engagement-title', countdownTitleStyle.color || countdownStyle.textColor || '#171717');
      countdown.style.setProperty('--qb-engagement-title-size', `${Number(countdownTitleStyle.fontSize) > 0 ? Number(countdownTitleStyle.fontSize) : 13}px`);
      countdown.style.setProperty('--qb-engagement-title-weight', String(Number(countdownTitleStyle.fontWeight) >= 100 ? Number(countdownTitleStyle.fontWeight) : 600));
      countdown.style.setProperty('--qb-engagement-time', countdownTimeStyle.color || countdownStyle.textColor || '#171717');
      countdown.style.setProperty('--qb-engagement-time-size', `${Number(countdownTimeStyle.fontSize) > 0 ? Number(countdownTimeStyle.fontSize) : 16}px`);
      countdown.style.setProperty('--qb-engagement-time-weight', String(Number(countdownTimeStyle.fontWeight) >= 100 ? Number(countdownTimeStyle.fontWeight) : 700));
      block.append(countdown);
    }
    const selectionChanged = () => { saved.cartResult=null; render(); };
    const chooseTier = tier => {
      if (adding || saved.transaction) return;
      selectedTier=tier;
      applyDefaults();
      selectionChanged();
    };
    const offers=createOffers(block,campaign,envelope,saved.native,saved,doc,copy,currency,shopCurrency,locale,mediaQuery,chooseTier,selectionChanged);
    let tierOffers=[];
    block.append(choices, ...(offers.hasModules?[offers.container]:[]), summary, button, status);

    function optionsAt(index) {
      return partials[index] || catalog.variants.find(variant => variant.id === selections[index])?.options || {};
    }
    function matches(variant, values) {
      return Object.keys(values).every(key => variant.options[key] === values[key]);
    }
    function availableForOption(index, name, value) {
      const selected = optionsAt(index);
      const earlier = catalog.optionNames.slice(0, catalog.optionNames.indexOf(name));
      return catalog.variants.some(variant => isSellableVariant(variant) && variant.options[name] === value &&
        earlier.every(option => !selected[option] || variant.options[option] === selected[option]));
    }
    function chooseVariant(index, name, value) {
      if (adding || saved.transaction) return;
      const current = optionsAt(index);
      let wanted = { ...current, [name]: value };
      let selected = resolveVariant(catalog.variants, wanted);
      if (!selected) {
        const earlier = catalog.optionNames.slice(0, catalog.optionNames.indexOf(name));
        const candidates = catalog.variants.filter(variant => variant.options[name] === value &&
          earlier.every(option => !current[option] || variant.options[option] === current[option]));
        if (!manual) {
          // Changing size must never silently replace a previously chosen color.
          selected = candidates.find(isSellableVariant) || candidates[0];
        }
        else if (!candidates.some(v => matches(v, wanted))) {
          wanted = Object.fromEntries(earlier.filter(key => current[key]).map(key => [key, current[key]]));
          wanted[name] = value;
        }
      }
      const choice = { id: selected?.id ?? null, partial: selected ? null : wanted };
      if (activeConfig().variants?.allowMixedVariants === false) {
        buyerSlots.clear();
        buyerSlots.set(0, choice);
      } else buyerSlots.set(index, choice);
      applyDefaults();
      saved.cartResult = null;
      status.textContent = '';
      render();
    }
    let activePricing = null;
    function renderSelectedVariantPrice(slot, index) {
      const selectedVariant = catalog.variants.find((variant) => variant.id === selections[index]);
      if (!selectedVariant) return;
      const originalMinor = normalizePriceMinor(selectedVariant.price, currency);
      const discountedMinor = activePricing?.lineDiscountedMinor?.[index] ?? originalMinor;
      const price = element(doc, 'span', 'qb-variant-price');
      price.append(element(doc, 'b', '', moneyMinor(discountedMinor, currency, locale)));
      if (originalMinor > discountedMinor) price.append(element(doc, 'del', '', moneyMinor(originalMinor, currency, locale)));
      slot.append(price);
    }
    function renderOption(slot, index, name) {
      const config = activeConfig();
      const selectorStyle = config.variants?.selectorStyle || 'dropdown';
      const values = [...new Set(catalog.variants.map((variant) => variant.options[name]).filter(Boolean))];
      const selected = optionsAt(index);
      const optionIndex = catalog.optionNames.indexOf(name);
      const usesImages = selectorStyle === 'image' && optionIndex === 0;
      const row = element(doc, 'div', 'qb-option');
      row.append(element(doc, 'span', 'qb-option-name', name));
      if (selectorStyle === 'dropdown') {
        const select = element(doc, 'select', 'qb-select');
        select.dataset.slotIndex = String(index);
        select.dataset.optionName = name;
        select.setAttribute('aria-label', copy('widget.item_option', 'Item {index}: {option}', { index: index + 1, option: name }));
        if (!selected[name]) {
          const prompt = element(doc, 'option', '', copy('widget.choose_option', 'Choose an option'));
          prompt.value = '';
          prompt.disabled = prompt.selected = true;
          select.append(prompt);
        }
        for (const value of values) {
          const soldOut = !availableForOption(index, name, value);
          const option = element(doc, 'option', '', `${value}${soldOut ? ` (${copy('widget.sold_out', 'Sold out')})` : ''}`);
          option.value = value;
          option.selected = selected[name] === value;
          select.append(option);
        }
        select.addEventListener('change', () => chooseVariant(index, name, select.value));
        row.append(select);
      } else {
        const valuesRow = element(doc, 'div', 'qb-values');
        for (const value of values) {
          const sources = usesImages ? [...new Set([
            ...(catalog.imagesByValue.get(value) || []), block.dataset.productImage, catalog.media,
          ])].filter(url => url && !catalog.failedImages.has(url)) : [];
          const image = sources[0];
          const hideCaption = usesImages
            ? Boolean(image) && config.variants?.showImageColorValue === false
            : selectorStyle === 'swatch' && config.variants?.showImageColorValue === false;
          const valueStyle = usesImages ? 'image' : selectorStyle === 'swatch' ? 'swatch' : 'text';
          const choice = element(doc, 'button', `qb-value qb-value-${valueStyle}`, hideCaption ? '' : value);
          choice.type = 'button';
          const soldOut = !availableForOption(index, name, value);
          choice.classList.toggle('qb-value-sold-out', soldOut);
          choice.setAttribute('aria-label', `${copy('widget.item_option', 'Item {index}: {option}', { index: index + 1, option: name })}: ${value}`);
          choice.setAttribute('aria-pressed', String(selected[name] === value));
          if (image) {
            const img = element(doc, 'img');
            img.alt = '';
            let source = 0;
            img.addEventListener('error', () => {
              catalog.failedImages.add(sources[source]);
              const next = sources[++source];
              if (next) img.src = next;
              else {
                img.remove();
                if (hideCaption) choice.textContent = value;
              }
            });
            img.src = image;
            choice.prepend(img);
          }
          if (selectorStyle === 'swatch') choice.style.setProperty('--qb-swatch', value);
          choice.addEventListener('click', () => chooseVariant(index, name, value));
          valuesRow.append(choice);
        }
        row.append(valuesRow);
      }
      slot.append(row);
    }
    function render() {
      if (!current()) return;
      const focusedGift=doc.activeElement?.closest?.('[data-tier-gifts]');
      const giftFocus=focusedGift ? {rule:doc.activeElement.closest('[data-offer-rule]')?.dataset.offerRule,slot:doc.activeElement.dataset.offerSlot} : null;
      tierOffers.forEach(view=>view.dispose());tierOffers=[];
      choices.replaceChildren();
      const quantity = selectedTier.quantity;
      saved.tierId=selectedTier.tierId;
      let accessory=offers.render(quantity);
      const tooLarge = quantity > capacity;
      const visible = tooLarge ? [] : visibleSelections(selections, quantity);
      const selectedIds = visible.filter(id => id != null);
      const incomplete = quantity <= maxQuantity && selectedIds.length < quantity;
      const validity = tooLarge ? {reason:'unrenderable'} : validateSelections(visible, catalog.variants);
      const unavailable = (incomplete && visible.some((id, i) => !id && partials[i] && !catalog.variants.some(v => isSellableVariant(v) && matches(v, partials[i]))))
        || !catalog.variants.some(isSellableVariant) || validity.reason === 'unavailable'
        || (incomplete && selectedIds.length > 0 && validateSelections(selectedIds, catalog.variants).reason === 'unavailable');
      const combinedShortage = !unavailable && accessory.lines.length > 0 && OfferCore.exceedsUnitLimit([
        ...selectedIds.map(id => ({ id, inventoryLimit: catalog.variants.find(v => v.id === id)?.suggestedUnits })),
        ...accessory.lines,
      ]);
      const marketOverride = campaign.marketId ? selectedTier.marketOverrides?.[campaign.marketId] : undefined;
      const preview = validity.reason ? null : discountTotal(selectedTier, visible, catalog.variants, currency, shopCurrency, marketOverride);
      const summaryPricing = preview?.total == null ? null : calculateSummary(selectedTier, visible, catalog.variants, marketOverride, currency);
      activePricing = summaryPricing;
      for (const [tierIndex, tier] of campaign.tiers.entries()) {
        const scratchGroup = scratchGroupFor(tierIndex);
        if (scratchGroup && scratchGroup.start === tierIndex && !revealedScratchGroups.has(scratchGroup.key)) {
          const underlying = [];
          for (let hiddenIndex = scratchGroup.start; hiddenIndex <= scratchGroup.end; hiddenIndex += 1) {
            const hiddenTier = campaign.tiers[hiddenIndex];
            const hiddenCard = element(doc, 'div', 'qb-tier qb-scratch-underlying-tier');
            const hiddenHeader = element(doc, 'div', 'qb-tier-header');
            hiddenHeader.append(element(doc, 'strong', '', hiddenTier.label || copy('widget.tier_items', '{quantity} items', { quantity: hiddenTier.quantity })));
            hiddenCard.append(hiddenHeader);
            underlying.push(hiddenCard);
          }
          choices.append(createScratchReveal(doc, tier.scratchCard?.style?.[mediaQuery.matches ? 'mobile' : 'desktop'], copy('widget.scratch_card_title', 'Scratch more special offers'), copy('widget.scratch_card_hint', 'Scratch to reveal'), copy('widget.scratch_card_revealed', 'Offer revealed'), () => { revealedScratchGroups.add(scratchGroup.key); render(); }, scratchGroup.end - scratchGroup.start + 1, underlying));
        }
        if (scratchGroup && !revealedScratchGroups.has(scratchGroup.key)) continue;
        const card = element(doc, 'div', `qb-tier${tier.tierId === selectedTier.tierId ? ' qb-tier-selected' : ''}`);
        card.dataset.tierId = tier.tierId;
        card.dataset.tierSelected=String(tier.tierId===selectedTier.tierId);
        const header = element(doc, 'button', 'qb-tier-header');
        header.type = 'button';
        header.setAttribute('aria-pressed', String(tier.tierId === selectedTier.tierId));
        const tierSelections = tier === selectedTier ? visible : allocateTier(tier.quantity).selections;
        const tierMarketOverride = campaign.marketId ? tier.marketOverrides?.[campaign.marketId] : undefined;
        const tierPreview = tier.quantity>capacity || validateSelections(tierSelections, catalog.variants).reason ? null : discountTotal(tier, tierSelections, catalog.variants, currency, shopCurrency, tierMarketOverride);
        const tierPricing = tierPreview?.total == null ? null : calculateSummary(tier, tierSelections, catalog.variants, tierMarketOverride, currency);
        const tierDiscountText = copy('widget.tier_discount_text', staticCopy['widget.bundles.discount_text'] || 'Save');
        const tierDiscountValue = tier.discountType === 'percentage'
          ? new Intl.NumberFormat(locale, {style:'percent', maximumFractionDigits:2}).format((tier.discountValue || 0) / 10000)
          : tier.discountValue !== undefined ? moneyMinor(tierMarketOverride?.mode === 'specified_amount' ? tierMarketOverride.amountMinor : tier.discountValue, currency, locale) : '';
        const tierSavingAmount = tierPricing ? moneyMinor(tierPricing.savings, currency, locale) : undefined;
        const tierTag = tier.tag ? OfferCore.formatBundleLabel(tier.tag, tierDiscountText, tierSavingAmount, tier.discountType === 'percentage' || tierPricing ? tierDiscountValue : undefined) : '';
        const titleRow = element(doc, 'span', 'qb-tier-title-row');
        titleRow.append(element(doc, 'strong', '', tier.label || copy('widget.tier_items', '{quantity} items', { quantity: tier.quantity })));
        if (activeConfig().showTierSavingsBadge === true && tierPricing?.savings > 0) titleRow.append(element(doc, 'span', 'qb-tier-savings-badge', copy('widget.tier_savings_badge', 'Save {saving_amount}', { saving_amount: tierSavingAmount, discount_text: tierDiscountText, discount_value: tierDiscountValue })));
        header.append(titleRow);
        const subtitle = typeof tier.subtitle === 'string' ? tier.subtitle.trim() : '';
        if (subtitle) header.append(element(doc, 'small', '', subtitle));
        if (tierPricing) {
          const tierPrice = element(doc, 'span', 'qb-tier-original');
          tierPrice.append(element(doc, 'span', 'qb-tier-price', moneyMinor(tierPricing.discounted, currency, locale)));
          if (tierPricing.original > tierPricing.discounted) tierPrice.append(element(doc, 'del', 'qb-tier-original', moneyMinor(tierPricing.original, currency, locale)));
          header.append(tierPrice);
        }
        if (tierTag) header.append(element(doc, 'span', 'qb-badge', tierTag));
        header.addEventListener('click', () => chooseTier(tier));
        card.append(header);
        if (!tooLarge && tier.tierId === selectedTier.tierId && (canChoose() || (combinedShortage && multiple))) {
          const slots = element(doc, 'div', 'qb-slots');
          const pages = Math.ceil(quantity / pageSize);
          page = Math.min(page, pages - 1);
          if (pages > 1) {
            const pager = element(doc, 'div', 'qb-summary-row');
            for (const delta of [-1, 1]) {
              const control = element(doc, 'button', '', delta < 0 ? '‹' : '›');
              control.type = 'button';
              control.dataset.slotPage = String(page + delta);
              control.disabled = page + delta < 0 || page + delta >= pages;
              control.setAttribute('aria-label', delta < 0 ? copy('widget.offer_previous', 'Previous') : copy('widget.offer_next', 'Next'));
              control.addEventListener('click', () => { page += delta; render(); });
              if (delta > 0) pager.append(element(doc, 'span', '', `${page + 1} / ${pages}`));
              pager.append(control);
            }
            slots.append(pager);
          }
          for (let index = page * pageSize; index < Math.min(quantity, (page + 1) * pageSize); index++) {
            const slot = element(doc, 'fieldset', 'qb-slot');
            slot.append(element(doc, 'legend', '', `#${index + 1}`));
            renderSelectedVariantPrice(slot, index);
            for (const name of catalog.optionNames) renderOption(slot, index, name);
            slots.append(slot);
          }
          card.append(slots);
        }
        if(campaign.gifts?.enabled && campaign.gifts.style?.[mediaQuery.matches?'mobile':'desktop']?.layout?.cardLayout==='tiered') {
          const giftView=createOffers(block,campaign,envelope,saved.native,saved,doc,copy,currency,shopCurrency,locale,mediaQuery,chooseTier,selectionChanged,true);
          giftView.render(tier.quantity,quantity);tierOffers.push(giftView);
          if(giftView.container.querySelector('[data-tier-gifts]'))card.append(giftView.container);
        }
        choices.append(card);
      }
      lineItems.replaceChildren();
      const quantities = new Map();
      selectedIds.forEach((id) => quantities.set(String(id), (quantities.get(String(id)) || 0) + 1));
      for (const [id, quantityForId] of quantities) {
        const variant = catalog.variants.find((item) => String(item.id) === id);
        if (!variant) continue;
        const row = element(doc, 'div', 'qb-summary-row qb-product-row');
        row.dataset.productRow = id;
        const label = Object.values(variant.options || {}).filter(Boolean).join(' / ') || variant.title;
        const rowUnavailable = !isSellableVariant(variant) || quantityForId > variant.suggestedUnits;
        const originalMinor = normalizePriceMinor(variant.price, currency) * quantityForId;
        const selectedIndexes = visible.reduce((indexes, selectedId, index) => {
          if (String(selectedId) === id) indexes.push(index);
          return indexes;
        }, []);
        const discountedMinor = selectedIndexes.reduce((sum, index) => sum + (summaryPricing?.lineDiscountedMinor?.[index] ?? normalizePriceMinor(variant.price, currency)), 0);
        const prices = element(doc, 'span', 'qb-product-prices');
        prices.append(element(doc, 'b', 'qb-product-price', safeAmount(discountedMinor)?moneyMinor(discountedMinor, currency, locale):copy('widget.calculated_at_checkout','Calculated at checkout')));
        if (safeAmount(originalMinor) && safeAmount(discountedMinor) && originalMinor > discountedMinor) prices.append(element(doc, 'del', 'qb-product-original', moneyMinor(originalMinor, currency, locale)));
        row.append(element(doc, 'span', '', `${label}${rowUnavailable ? ` (${copy('widget.sold_out', 'Sold out')})` : ''} × ${quantityForId}`), prices);
        lineItems.append(row);
      }
      const showTotals = !incomplete && !unavailable && Boolean(summaryPricing);
      originalRow.hidden = savingsRow.hidden = totalRow.hidden = !showTotals;
      const safeComposite=summaryPricing && [summaryPricing.original+accessory.original,summaryPricing.discounted+accessory.discounted,summaryPricing.savings+accessory.savings,quantity+accessory.quantity].every(safeAmount);
      // The main exchange rate may be deferred even when the accessory quote is verified.
      const deferred = preview?.total === null && [preview.original + accessory.original, quantity + accessory.quantity].every(safeAmount);
      const accessoryActive = accessory.safe && !unavailable && !tooLarge && (incomplete || deferred || safeComposite);
      if (!incomplete && !accessoryActive && accessory.quantity > 0) accessory = offers.invalidate();
      for(const line of accessoryActive ? OfferCore.receiptUnits(accessory.lines) : []) {
        const row=element(doc,'div','qb-summary-row qb-offer-receipt');row.dataset.offerRole=line.role;
        const roleLabel=copy(line.role==='gift'?'widget.gifts.cart_label':'widget.bundles.cart_label',line.role==='gift'?'🎁 {product_title} {variant_name}':OfferCore.bundleCartLabel(locale));
        const { title, detail } = OfferCore.offerReceiptParts(roleLabel, line.title, line.variantTitle);
        const suffix = line.role === 'gift' && line.quantity === 1 ? '' : ` × ${line.quantity}`;
        const label = element(doc, 'span', 'qb-receipt-label', title + (detail ? '' : suffix));
        if (detail) {
          const variant = element(doc, 'span', 'qb-receipt-variant', detail + suffix);
          variant.dataset.receiptVariant = '';
          label.append(variant);
        }
        row.append(label);
        if(line.role!=='gift') {
          const bundleDevice=campaign.bundles?.style?.[mediaQuery.matches?'mobile':'desktop'];
          row.style.setProperty('--qb-offer-receipt-bundle-price-color',bundleDevice?.colors?.price || bundleDevice?.colors?.text || '#171717');
          row.style.setProperty('--qb-offer-receipt-bundle-price-size',`${bundleDevice?.typography?.price?.sizePx || 14}px`);
          row.style.setProperty('--qb-offer-receipt-bundle-price-weight',String(bundleDevice?.typography?.price?.weight || 600));
          row.style.setProperty('--qb-offer-receipt-bundle-original-color',bundleDevice?.colors?.comparePrice || '#777777');
          row.style.setProperty('--qb-offer-receipt-bundle-original-size',`${bundleDevice?.typography?.comparePrice?.sizePx || 12}px`);
          row.style.setProperty('--qb-offer-receipt-bundle-original-weight',String(bundleDevice?.typography?.comparePrice?.weight || 400));
          const prices=element(doc,'span','qb-product-prices');
          prices.append(element(doc,'b','qb-product-price',moneyMinor(line.discountedMinor,currency,locale)));
          if(line.priceMinor>line.discountedMinor)prices.append(element(doc,'del','qb-product-original',moneyMinor(line.priceMinor,currency,locale)));
          row.append(prices);
        }
        lineItems.append(row);
      }
      originalAmount.textContent = showTotals ? moneyMinor(summaryPricing.original + (accessoryActive ? accessory.original : 0), currency, locale) : '';
      const savings = showTotals ? summaryPricing.savings + (accessoryActive ? accessory.savings : 0) : 0;
      savingsAmount.textContent = showTotals ? (savings > 0 ? '-' : '') + moneyMinor(savings, currency, locale) : '';
      total.textContent = showTotals ? moneyMinor(summaryPricing.discounted + (accessoryActive ? accessory.discounted : 0), currency, locale) : '';
      const showPrices = activeConfig().showPriceSummary !== false;
      const requiresCheckoutNote = showPrices && !validity.reason && !unavailable && !summaryPricing;
      checkoutNote.hidden = !requiresCheckoutNote;
      checkoutNote.textContent = requiresCheckoutNote ? copy('widget.calculated_at_checkout', 'Calculated at checkout') : '';
      const hasDetails = activeConfig().showCartVariantDetails !== false && lineItems.childElementCount > 0;
      summary.hidden = !hasDetails && !(showPrices && showTotals) && !requiresCheckoutNote;
      const transaction=saved.transaction;
      const canCheck=transaction?.status==='uncertain' && typeof transaction.resolve==='function';
      const cartQuantity = quantity + (accessoryActive ? accessory.quantity : 0);
      if (canCheck) buttonLabel.textContent = copy('widget.check_cart', 'Check cart');
      else if (unavailable || combinedShortage) buttonLabel.textContent = copy('widget.sold_out', 'Sold out');
      else if (incomplete) buttonLabel.textContent = copy('widget.select_options_progress', progressTemplate, { selected_quantity: selectedIds.length, quantity });
      else if (!showTotals) buttonLabel.textContent = copy('widget.add_to_cart_quantity', 'Add {quantity} to cart', { quantity: cartQuantity });
      else buttonLabel.textContent = copy('widget.add_to_cart', 'Add {quantity} to cart · {price}', { quantity: cartQuantity, price: total.textContent });
      const busy=adding || transaction?.status==='pending' || transaction?.checking===true;
      for (const controls of [choices,offers.container]) {
        if (busy || transaction) controls.setAttribute('inert','');
        else controls.removeAttribute('inert');
      }
      buttonLabel.hidden = busy;
      rotator.hidden = !busy;
      button.setAttribute('aria-label', buttonLabel.textContent);
      button.setAttribute('aria-busy', String(busy));
      button.disabled = busy || (transaction ? !canCheck : unavailable || combinedShortage || Boolean(validity.reason));
      if(giftFocus?.slot!==undefined)for(const input of choices.querySelectorAll('.qb-tier-selected [data-offer-slot]')){
        if(input.dataset.offerSlot===giftFocus.slot && input.closest('[data-offer-rule]')?.dataset.offerRule===giftFocus.rule){input.focus({preventScroll:true});break;}
      }
      const result=saved.cartResult;
      status.textContent = (validity.insufficient || combinedShortage) && !transaction ? copy('widget.no_stock', 'Not enough available variants for this quantity.')
        : tooLarge && !transaction ? copy('widget.offer_unavailable', 'Unavailable') : incomplete && !transaction ? '' : result?.status === 'added' ? copy('widget.cart_success', '{quantity} items were added as {lines} cart lines.', {quantity:result.quantity,lines:result.lines}) : transaction?.status==='uncertain' || result?.status==='uncertain'
        ? copy('widget.cart_uncertain', 'We could not confirm your cart. Check it before trying again.') : result?.status==='invalid'
          ? copy('widget.no_stock', 'Not enough available variants for this quantity.') : result?.status==='unavailable' ? copy('widget.offer_unavailable','Unavailable') : result?.status==='failed' ? copy('widget.cart_failure', 'Bundle could not be added. Your selections have been kept so you can retry.') : '';
    }
    saved.render=render;
    // Keep an immutable comparison even if the theme shares its initial request
    // between blocks. Legacy responses without a revision still include tiers.
    const snapshot = stableData({...envelope,nextChangeAt:undefined});
    let nextStart = Date.parse(envelope.nextChangeAt);
    const rules = purchaseRules(envelope);
    const presentation = stableData({...campaign,revision:undefined});
    let nextPresentation;
    const expires = Date.parse(campaign.endsAt);
    let expiryTimer, tierExpiryTimer, verifying;
    const expired = () => Number.isFinite(expires) && Date.now() >= expires;
    const verify = (transaction = null, boundary = false) => {
      if (verifying) return verifying;
      verifying = (async () => {
        try {
          const latest = await readCampaign();
          if (!current() || !block.isConnected || (saved.transaction ?? null) !== transaction) return false;
          if (!latest?.campaign || missedBoundary(latest)) {
            waitForCampaign(Date.parse(latest?.nextChangeAt), missedBoundary(latest));
            return false;
          }
          if (saved.cartResult?.status==='unavailable') {
            saved.cartResult=null;
            render();
          }
          if (stableData({...latest,nextChangeAt:undefined}) === snapshot) {
            nextStart = Date.parse(latest.nextChangeAt);
            scheduleExpiry();
            return true;
          }
          // A bare revision change remains conservative. Cosmetic edits do not
          // change cart identity, markets, eligibility, quantities or prices.
          if (purchaseRules(latest) === rules && stableData({...latest.campaign,revision:undefined}) !== presentation) {
            if (transaction) nextPresentation=latest;
            else await mountBlock(block, fetcher, lifecycle, latest);
            return true;
          }
          // Changed rules require a new buyer click. Reuse the fresh response
          // and native catalog but never carry accessory choices to a new rule.
          saved.choices = new Map();
          saved.tierId = undefined;
          saved.cartResult = null;
          await mountBlock(block, fetcher, lifecycle, latest);
        } catch (error) {
          if (current() && boundary && !saved.transaction) {
            waitForCampaign(undefined, retryableCampaignRead(error), error?.cooldown);
          } else if (current()) {
            saved.cartResult = {status:transaction ? 'failed' : 'unavailable'};
            render();
          }
        }
        return false;
      })().finally(() => { verifying = undefined; });
      return verifying;
    };
    const onReturn = event => {
      if (event?.type === 'pageshow' && !event.persisted) return;
      if (current() && !saved.transaction && !adding && doc.visibilityState !== 'hidden') void verify();
    };
    const scheduleExpiry = () => {
      if (expiryTimer !== undefined) clearTimeout(expiryTimer);
      if (tierExpiryTimer !== undefined) clearTimeout(tierExpiryTimer);
      if (!current()) return;
      const now = Date.now();
      // During a cart write, settleCart rearms the timer after confirmation.
      if (expired()) {
        if (saved.transaction) return;
        waitForCampaign();
        if (doc.visibilityState !== 'hidden' && block.isConnected) void mountBlock(block,fetcher,lifecycle);
        return;
      }
      const boundary = Math.min(Number.isFinite(expires) ? expires : Infinity,
        Number.isFinite(nextStart) && !saved.transaction ? Math.max(now, nextStart) : Infinity,
        ...campaign.tiers.map(tier => tier.countdown?.enabled && tier.countdown.endsAt ? Date.parse(tier.countdown.endsAt) : Infinity));
      if (!Number.isFinite(boundary) || typeof setTimeout !== 'function') return;
      expiryTimer = setTimeout(() => {
        if (!current()) return;
        const tierBoundaryReached = campaign.tiers.some(tier => tier.countdown?.enabled && tier.countdown.endsAt && Date.parse(tier.countdown.endsAt) <= Date.now());
        if (tierBoundaryReached && !saved.transaction) {
          if (block.isConnected && doc.visibilityState !== 'hidden') void mountBlock(block, fetcher, lifecycle);
          return;
        }
        if (!expired() && Date.now() >= nextStart && !saved.transaction) {
          nextStart = NaN;
          if (block.isConnected && doc.visibilityState !== 'hidden') void verify(null, true);
        }
        scheduleExpiry();
      },Math.min(2147483647,boundary-now));
    };
    saved.scheduleExpiry = scheduleExpiry;
    const watchCampaign = () => {
      doc.addEventListener?.('visibilitychange',onReturn);
      scope.addEventListener?.('pageshow',onReturn);
      scheduleExpiry();
    };
    const onViewportChange = () => { applyDefaults(); render(); };
    const resizeObserver=typeof scope.ResizeObserver==='function'?new scope.ResizeObserver(()=>render()):null;
    resizeObserver?.observe(block);
    if (typeof mediaQuery.addEventListener === 'function') mediaQuery.addEventListener('change', onViewportChange);
    else if (typeof mediaQuery.addListener === 'function') mediaQuery.addListener(onViewportChange);
    lifecycle.cleanup = () => {
      if (expiryTimer !== undefined) clearTimeout(expiryTimer);
      if (tierExpiryTimer !== undefined) clearTimeout(tierExpiryTimer);
      doc.removeEventListener?.('visibilitychange',onReturn);
      scope.removeEventListener?.('pageshow',onReturn);
      offers.dispose?.();
      tierOffers.forEach(view=>view.dispose());tierOffers=[];
      resizeObserver?.disconnect();
      if (typeof mediaQuery.removeEventListener === 'function') mediaQuery.removeEventListener('change', onViewportChange);
      else if (typeof mediaQuery.removeListener === 'function') mediaQuery.removeListener(onViewportChange);
    };
    saved.cleanup=lifecycle.cleanup;
    lifecycle.resume = () => {
      watchCampaign();
      if (!current()) return;
      onReturn();
      resizeObserver?.observe(block);
      if (typeof mediaQuery.addEventListener === 'function') mediaQuery.addEventListener('change', onViewportChange);
      else if (typeof mediaQuery.addListener === 'function') mediaQuery.addListener(onViewportChange);
      render();
    };
    button.addEventListener('click', async () => {
      if (button.disabled || adding || !current() || !block.contains(button) || !block.isConnected) return;
      const pending=saved.transaction;
      if(pending) {
        if(pending.status!=='uncertain' || pending.checking || typeof pending.resolve!=='function')return;
        pending.checking=true;saved.render?.();
        let result;
        try{result=await pending.resolve();}catch(_){result={status:'uncertain',resolve:pending.resolve};}
        await settleCart(result,pending.items,pending);
        return;
      }
      adding = true;
      saved.cartResult=null;
      status.textContent = '';
      render();
      const quantity = selectedTier.quantity;
      const selectedItems = visibleSelections(selections, quantity);
      const mainItems=buildCartItems(selectedItems,catalog.variants);
      const accessory=offers.quote;
      const summaryPricing=calculateSummary(selectedTier,selectedItems,catalog.variants,campaign.marketId?selectedTier.marketOverrides?.[campaign.marketId]:undefined,currency);
      const safeComposite=summaryPricing && [summaryPricing.original+accessory.original,summaryPricing.discounted+accessory.discounted,quantity+accessory.quantity].every(safeAmount);
      const useComposite=offers.enabled;
      const context = scope.crypto?.randomUUID?.() || `qb-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const items=useComposite?buildCompositeItems(mainItems,accessory.safe && safeComposite?accessory.lines:[],{campaignId:campaign.id,productId,productHandle:block.dataset.productHandle || '',context,shopHandle:campaign.shopHandle || shop || scope.Shopline?.handle,campaignName:campaign.name,productTitle:block.dataset.productTitle || block.dataset.productHandle || productId}):buildCartItems(selectedItems,catalog.variants,{campaignId:campaign.id,productId,shopHandle:campaign.shopHandle || shop || scope.Shopline?.handle,campaignName:campaign.name});
      const transaction={status:'pending',items,productId,productHandle:block.dataset.productHandle || '',themeVersion:block.dataset.themeVersion,fetcher};
      saved.transaction=transaction;
      // Freeze the buyer's choices at click time. Verify after the (potentially
      // slow) cart snapshot, immediately before POST. Never replay an unknown write.
      const beforeWrite = async () => {
        if (verifying) await verifying;
        if (!current() || !block.isConnected || saved.transaction !== transaction) return false;
        return await verify(transaction) && current() && block.isConnected && !expired();
      };
      const result = useComposite
        ? await addComposite(items, fetcher, undefined, beforeWrite)
        : await addBundle(selectedItems, catalog.variants, fetcher, undefined, {
            campaignId:campaign.id, productId, shopHandle:campaign.shopHandle || shop || scope.Shopline?.handle, campaignName:campaign.name,
          }, beforeWrite);
      adding = false;
      await settleCart(result,items,transaction);
    });
    async function settleCart(result,items,transaction) {
      if(transaction && saved.transaction!==transaction)return;
      if(transaction && result.status==='uncertain') {
        transaction.status='uncertain';transaction.resolve=result.resolve;transaction.checking=false;
      } else if(transaction) saved.transaction=null;
      if (result.status === 'cancelled') {
        saved.render?.();
        saved.scheduleExpiry?.();
        return;
      }
      saved.cartResult={status:result.status,quantity:items.reduce((n,item)=>n+item.quantity,0),lines:items.length};
      if (!saved.transaction && nextPresentation && current()) {
        await mountBlock(block,fetcher,lifecycle,nextPresentation);
      } else saved.render?.();
      if (!saved.transaction) saved.scheduleExpiry?.();
      if(result.status==='added')await notifyThemeCartUpdated(items,{
        productId:transaction?.productId || productId,productHandle:transaction?.productHandle || block.dataset.productHandle || '',themeVersion:transaction?.themeVersion || block.dataset.themeVersion,
        cartResponse:result.cartResponse,fetcher:transaction?.fetcher || fetcher,
      },scope).catch(()=>{ /* Optional notification cannot change a confirmed result. */ });
    }
    render();
    watchCampaign();
  }

  const blockSelector = '[data-qb-test-block]';
  const catalogSelector = '[data-qb-test-catalog]';
  const blockLifecycles = new WeakMap();
  let observingBlocks = false;
  const dispose = lifecycle => {
    if (!lifecycle || lifecycle.disposed) return;
    lifecycle.disposed = true;
    lifecycle.cleanup?.();
  };
  const mountOnce = block => {
    if (!block.isConnected) return;
    const previous = blockLifecycles.get(block);
    const context = offerContext(block);
    const marker = block.querySelector(':scope > ' + catalogSelector);
    if (previous?.context === context && (!marker || previous.marker === marker)) {
      if (!previous.disposed) return;
      previous.disposed = false;
      if (previous.resume) { previous.resume(); return; }
      if (previous.loading) return;
    }
    dispose(previous);
    blockLifecycles.delete(block);
    block.hidden = true;
    // The template emits this marker after the last variant. Attribute-only
    // changes must never relabel a pending request's original native catalog.
    if (!marker || offerContext(marker) !== context || !block.querySelector('[data-variant-id]')) return;
    const lifecycle = { context, marker, disposed: false, loading: true };
    blockLifecycles.set(block, lifecycle);
    mountBlock(block, scope.fetch, lifecycle).catch(() => {
      if (!lifecycle.disposed) block.hidden = true;
    }).finally(() => { lifecycle.loading = false; });
  };
  const start = () => {
    if (!scope.document) return;
    const mount = () => {
      scope.document.querySelectorAll(blockSelector).forEach(mountOnce);
      if (observingBlocks || !scope.MutationObserver || !scope.document.documentElement) return;
      observingBlocks = true;
      new scope.MutationObserver(records => {
        const changed = new Set();
        for (const record of records) {
          if (record.type === 'attributes') {
            if (record.target.matches(blockSelector)) changed.add(record.target);
            else if (blockLifecycles.has(record.target)) {
              dispose(blockLifecycles.get(record.target));
              blockLifecycles.delete(record.target);
            }
            continue;
          }
          for (const node of record.removedNodes) {
            if (node.nodeType !== 1 || node.isConnected) continue;
            if (node.matches(blockSelector)) dispose(blockLifecycles.get(node));
            node.querySelectorAll(blockSelector).forEach(block => dispose(blockLifecycles.get(block)));
          }
          for (const node of record.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.matches(blockSelector)) changed.add(node);
            node.querySelectorAll(blockSelector).forEach(block => changed.add(block));
            if (node.matches(catalogSelector)) {
              const block = node.closest(blockSelector);
              if (block) changed.add(block);
            }
          }
        }
        changed.forEach(mountOnce);
      }).observe(scope.document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: [...contextAttributes, 'data-qb-test-block'] });
    };
    if (scope.document.readyState === 'loading') scope.document.addEventListener('DOMContentLoaded', mount, { once: true });
    else mount();
  };

  scope.QuantityBreaksTestTheme = {
    start,
    resolveVariant,
    visibleSelections,
    validateSelections,
    buildCartItems,
    buildCompositeItems,
    addComposite,
    nativePriceMinor,
    readNativeOffers,
    addBundle,
    readCatalog,
    discountTotal,
    moneyMinor,
    normalizePriceMinor,
    calculateDisplayPricing,
    calculateSummary,
    notifyThemeCartUpdated,
    mountBlock,
  };

  start();
})(globalThis);
