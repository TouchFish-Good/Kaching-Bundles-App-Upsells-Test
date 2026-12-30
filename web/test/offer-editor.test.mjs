import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
await i18n.use(initReactI18next).init({
  lng: "en",
  resources: {
    en: {
      translation: JSON.parse(
        await readFile(
          new URL("../src/locales/en.json", import.meta.url),
          "utf8",
        ),
      ),
    },
  },
  interpolation: { escapeValue: false },
});
import { test } from "node:test";
import React, { act } from "react";
import { createServer } from "vite";
import { JSDOM, VirtualConsole } from "jsdom";
import { effectiveOfferColumns, defaultOfferModule } from "../../shared/offer-core.mjs";
const rule = (id, quantity = 2) => ({
  ruleId: id,
  displayOrder: 0,
  productId: id,
  allowedVariantIds: [id + "s", id + "l"],
  quantity: 1,
  label: "Gift",
  labelPosition: "corner",
  showImage: true,
  discountType: "fixed_price",
  discountValue: 0,
  trigger: { type: "quantity", operator: "gte", quantity },
});
const moduleFor = (kind, items) => ({
  ...defaultOfferModule(kind),
  enabled: true,
  items: items.map((r, i) => ({ ...r, displayOrder: i })),
});
const products = ["a", "b", "c"].map((id) => ({
  id,
  title: "Product " + id,
  identityVerified: true,
  available: true,
  variants: ["s", "l"].map((s, i) => ({
    id: id + s,
    title: s,
    available: true,
    price: {
      amountMinor: 1000 + i * 1000,
      currencyCode: "USD",
      currencyDecimals: 2,
    },
  })),
}));
const base = {
  offerCurrencyCode: 'USD',
  device: "desktop",
  accent: "#171717",
  locale: "en",
  previewOnly: true,
  compact: true,
  notify: () => {},
  tiers: [
    { tierId: "t2", quantity: 2, label: "Two", discountPercent: 0 },
    {
      tierId: "t4",
      quantity: 4,
      label: "Four",
      discountPercent: 0,
      recommended: true,
    },
  ],
  config: {
    allowMixed: true,
    showSelectors: false,
    selectorStyle: "Dropdown",
    imageTileSize: 48,
    imageTileRadius: 6,
    showImageColorValue: true,
    widgetFontSize: 14,
    showStock: false,
    showPricing: true,
  },
};
async function harness(run) {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
  });
  const jsdomErrors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error) => jsdomErrors.push(error.message));
  virtualConsole.sendTo(console);
  const dom = new JSDOM('<div id="root"></div>', {
    url: "http://localhost",
    virtualConsole,
  });
  const keys = [
    "window",
    "document",
    "HTMLElement",
    "ResizeObserver",
    "IS_REACT_ACT_ENVIRONMENT",
  ];
  const old = Object.fromEntries(keys.map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  // ReactDOM detects input-event support at import time; install the DOM first.
  const { createRoot } = await import("react-dom/client");
  const { Simulate } = await import("react-dom/test-utils");
  const root = createRoot(document.getElementById("root"));
  try {
    await run({
      vite,
      root,
      render: async (C, p) => act(() => root.render(React.createElement(C, p))),
      click: async (el) => act(() => el.click()),
      change: async (el, value) =>
        act(() => {
          const proto =
            el.tagName === "SELECT"
              ? window.HTMLSelectElement.prototype
              : el.tagName === "TEXTAREA"
                ? window.HTMLTextAreaElement.prototype
                : window.HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
          if (el.tagName === "SELECT")
            el.dispatchEvent(new window.Event("change", { bubbles: true }));
          else Simulate.change(el, { target: { value } });
        }),
    });
  } finally {
    await act(() => root.unmount());
    Object.assign(globalThis, old);
    dom.window.close();
    await vite.close();
    assert.deepEqual(jsdomErrors, [], "unexpected jsdom exceptions must fail the DOM harness");
  }
}
test("editor preview automatically includes both gifts at four and only A at two without gift cancellation", () =>
  harness(async ({ vite, render, click }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule(
      "/src/prototype/StorefrontWidget.tsx",
    );
    await render(StorefrontWidget, {
      ...base,
      gifts: moduleFor("gifts", [rule("a", 2), rule("b", 3)]),
      offerPreview: { state: "ready", products },
    });
    assert.ok(
      document.querySelector('[data-offer-kind="gifts"]'),
      "gift offer preview must render",
    );
    assert.equal(
      document.querySelectorAll(
        '[data-offer-kind="gifts"] [data-included="true"]',
      ).length,
      2,
    );
    assert.equal(
      document.querySelector(
        '[data-offer-kind="gifts"] input[type="checkbox"]',
      ),
      null,
    );
    assert.doesNotMatch(document.querySelector('[data-offer-kind="gifts"]').textContent,/Included/);
    await click(
      [...document.querySelectorAll("button")].find((b) =>
        b.textContent.includes("Two"),
      ),
    );
    assert.equal(
      document.querySelectorAll(
        '[data-offer-kind="gifts"] [data-included="true"]',
      ).length,
      1,
    );
  }));

test('tier label variables render their translated values instead of placeholder tokens',()=>harness(async({vite,render})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 await render(StorefrontWidget,{...base,tiers:[{...base.tiers[0],tag:'{discount_text} {saving_amount} {discount_value}',discountType:'percentage',discountPercent:10,discountValue:10}],translations:{'widget.tier_discount_text':'Save'},offerPreview:{state:'ready',products}});
 const tag=document.querySelector('[class*="tierTag"]');
 assert.ok(tag);
 assert.doesNotMatch(tag.textContent,/\{discount_text\}|\{saving_amount\}|\{discount_value\}/);
 assert.match(tag.textContent,/Save/);
}));
test("bundle choices support multiple cancel, variant totals and explicit empty localized title", () =>
  harness(async ({ vite, render, click, change }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule(
      "/src/prototype/StorefrontWidget.tsx",
    );
    const bundles = {
      ...moduleFor("bundles", [
        { ...rule("a"), discountType: "percentage", discountValue: 5000 },
        { ...rule("b"), discountType: "percentage", discountValue: 5000 },
      ]),
      selectionMode: "multiple",
    };
    await render(StorefrontWidget, {
      ...base,
      bundles,
      translations: { "widget.bundles.title": "" },
      offerPreview: { state: "ready", products },
    });
    const area = document.querySelector('[data-offer-kind="bundles"]');
    assert.ok(area);
    assert.equal(area.querySelector("h3"), null);
    const checkboxes = () => [
      ...area.querySelectorAll('[role="checkbox"]'),
    ];
    await click(checkboxes()[0]);
    await click(checkboxes()[1]);
    assert.equal(area.querySelectorAll('[data-included="true"]').length, 2);
    assert.equal(document.querySelector("[data-offer-summary]"), null);
    await change(area.querySelector("select"), "al");
    assert.equal(document.querySelector("[data-offer-summary]"), null);
    await click(checkboxes()[1]);
    assert.equal(area.querySelectorAll('[data-included="true"]').length, 1);
  }));
test("missing trusted price and unknown availability cannot include gifts", () =>
  harness(async ({ vite, render }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule(
      "/src/prototype/StorefrontWidget.tsx",
    );
    await render(StorefrontWidget, {
      ...base,
      gifts: moduleFor("gifts", [rule("a")]),
      offerPreview: {
        state: "ready",
        products: [
          {
            ...products[0],
            variants: products[0].variants.map((v) => ({
              ...v,
              available: undefined,
              price: null,
            })),
          },
        ],
      },
    });
    assert.equal(
      document.querySelectorAll(
        '[data-offer-kind="gifts"] [data-included="true"]',
      ).length,
      0,
    );
    assert.match(
      document.querySelector('[data-offer-kind="gifts"]').textContent,
      /unavailable/i,
    );
  }));
const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 25)));
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
function pickerProducts() {
  return products.map((p) => ({
    ...p,
    optionNames: ["Size"],
    variants: p.variants.map((v) => ({
      ...v,
      price: v.price.amountMinor / 100,
      compareAtPrice: null,
      inventory: 100,
      options: [{ name: "Size", value: v.title }],
      imageUrl: null,
      inventoryPolicy: "continue",
    })),
  }));
}
test("independent sibling switches retain config when off and roundtrip the original save bar", () =>
  harness(async ({ vite, render, click, root }) => {
    const { CampaignEditor } = await vite.ssrLoadModule(
      "/src/prototype/CampaignEditor.tsx",
    );
    const { campaignToServer, serverToCampaign } = await vite.ssrLoadModule(
      "/src/prototype/campaign-adapter.ts",
    );
    const calls = [];
    let saved;
    const fetcher = async (url, opts = {}) => {
      calls.push(String(url));
      if (String(url).includes("/markets"))
        return json({ shopCurrencyCode: "USD", markets: [] });
      if (String(url).includes("/products"))
        return json({
          products: pickerProducts(),
          missingIds: [],
          nextPageInfo: null,
        });
      if (String(url).includes("/coverage"))
        return json({ state: "clear", conflicts: [] });
      if (String(url).includes("/offer-preview")) {
        const body = JSON.parse(opts.body);
        return json({ version: 2, ...body, products });
      }
      return json({ translations: {} });
    };
    const campaign = {
      id: "draft",
      name: "Draft",
      discountName: "Savings",
      status: "Draft",
      scope: { kind: "products", productIds: ["main"], excludedProductIds: [] },
      tiers: base.tiers,
      startsAt: "2026-11-25T00:00:00.000Z",
      neverExpires: true,
      gifts: moduleFor("gifts", [rule("a")]),
      bundles: { ...moduleFor("bundles", [rule("b")]), enabled: false },
    };
    const props = {
      campaign,
      campaigns: [],
      fetcher,
      notify: () => {},
      onCancel: () => {},
      onSave: async (v) => {
        saved = v;
      },
    };
    await render(CampaignEditor, props);
    await settle();
    const panel = (kind) =>
      document.querySelector(`[data-offer-panel="${kind}"]`);
    const sw = (kind) => panel(kind).querySelector('[role="switch"]');
    assert.equal(
      sw("gifts").parentElement,
      panel("gifts").querySelector('[aria-controls="offer-config-gifts"]').parentElement,
      "switch and expansion are siblings",
    );
    await click(panel("gifts").querySelector('[aria-controls="offer-config-gifts"]'));
    await settle();
    assert.ok(panel("gifts").querySelector("fieldset"));
    await click(sw("gifts"));
    assert.equal(sw("bundles").getAttribute("aria-checked"), "false");
    assert.ok(panel("gifts").querySelector("fieldset"), "disabled module remains expanded");
    await click(sw("gifts"));
    await settle();
    assert.ok(
      panel("gifts").querySelector("fieldset"),
      "re-enable restores expanded contents",
    );
    await click(sw("bundles"));
    assert.equal(sw("gifts").getAttribute("aria-checked"), "true");
    await click(sw("gifts"));
    const bar = document.querySelector('[class*="editorSaveBar"]');
    assert.ok(bar);
    await click(bar.querySelector("button:last-child"));
    await settle();
    assert.ok(saved);
    assert.equal(saved.gifts.enabled, false);
    assert.deepEqual(saved.gifts.items, campaign.gifts.items);
    assert.equal(saved.bundles.enabled, true);
    // The real adapter retains both configs, including a disabled module.
    const adapter = await vite.ssrLoadModule(
      "/src/prototype/campaign-adapter.ts",
    );
    const toServer = adapter.toCampaignDraft;
    const fromServer = adapter.toAdminCampaign;
    assert.equal(typeof toServer, "function");
    const dto = toServer(saved);
    const back = fromServer({
      ...dto,
      revision: 1,
      updatedAt: "2026-11-25T00:00:00.000Z",
    });
    assert.deepEqual(back.gifts, saved.gifts);
    assert.deepEqual(back.bundles, saved.bundles);
    await act(() =>
      root.render(
        React.createElement(CampaignEditor, {
          ...props,
          key: "reload",
          campaign: back,
        }),
      ),
    );
    await settle();
    assert.equal(sw("gifts").getAttribute("aria-checked"), "false");
    assert.equal(sw("bundles").getAttribute("aria-checked"), "true");
  }));
test("legacy editor issues no offer-preview requests while both modules are disabled", () =>
  harness(async ({ vite, render }) => {
    const { CampaignEditor } = await vite.ssrLoadModule(
      "/src/prototype/CampaignEditor.tsx",
    );
    const calls = [];
    await render(CampaignEditor, {
      campaign: null,
      campaigns: [],
      onSave: async () => {},
      onCancel: () => {},
      notify: () => {},
      fetcher: async (url) => {
        calls.push(String(url));
        return json(
          String(url).includes("/markets")
            ? { shopCurrencyCode: "USD", markets: [] }
            : {
                products: [],
                missingIds: [],
                nextPageInfo: null,
                translations: {},
              },
        );
      },
    });
    await settle();
    assert.equal(
      calls.some((url) => url.includes("/offer-preview")),
      false,
    );
  }));
test("single mode chooses one explicitly selected fixed-one rule by actual saving", () =>
  harness(async ({ vite, render, click, change }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule(
      "/src/prototype/StorefrontWidget.tsx",
    );
    const config = moduleFor("bundles", [
      { ...rule("a"), discountType: "percentage", discountValue: 5000 },
      { ...rule("b"), discountType: "fixed_amount", discountValue: 800 },
    ]);
    const props = {
      ...base,
      bundles: { ...config, selectionMode: "multiple" },
      offerPreview: { state: "ready", products },
    };
    await render(StorefrontWidget, props);
    for (const checkbox of document.querySelectorAll(
      '[data-offer-kind="bundles"] [role="checkbox"]',
    ))
      await click(checkbox);
    await render(StorefrontWidget, {
      ...props,
      bundles: { ...config, selectionMode: "single" },
    });
    assert.equal(document.querySelectorAll('[data-included="true"]').length, 1);
    assert.equal(
      document
        .querySelector('[data-included="true"]')
        .getAttribute("data-rule-id"),
      "b",
    );
    assert.equal(document.querySelector('[data-rule-id="b"] input[type="number"]'), null);
    assert.equal(document.querySelector("[data-offer-summary]"), null);
  }));
test("grid and carousel honor independent devices, keep choices and support keyboard scrolling", () =>
  harness(async ({ vite, render, click }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule(
      "/src/prototype/StorefrontWidget.tsx",
    );
    const bundles = {
      ...moduleFor("bundles", [rule("a"), rule("b")]),
      selectionMode: "multiple",
    };
    bundles.style.desktop.layout.mode = "carousel";
    const props = {
      ...base,
      bundles,
      offerPreview: { state: "ready", products },
    };
    await render(StorefrontWidget, props);
    await click(
      document.querySelector(
        '[data-offer-kind="bundles"] [role="checkbox"]',
      ),
    );
    assert.equal(
      document.querySelector('[data-offer-kind="bundles"]').dataset.layout,
      "carousel",
    );
    const region = document.querySelector(
      '[data-offer-kind="bundles"] [role="region"]',
    );
    let scroll;
    region.scrollBy = (v) => {
      scroll = v;
    };
    await act(() =>
      region.dispatchEvent(
        new window.KeyboardEvent("keydown", {
          key: "ArrowRight",
          bubbles: true,
        }),
      ),
    );
    assert.ok(scroll.left > 0);
    await render(StorefrontWidget, { ...props, device: "mobile" });
    assert.equal(
      document.querySelector('[data-offer-kind="bundles"]').dataset.layout,
      "grid",
    );
    assert.equal(
      document.querySelector('[data-offer-kind="bundles"]').dataset.columns,
      "1",
    );
    assert.equal(document.querySelectorAll('[data-included="true"]').length, 1);
  }));
test("locked gift unlocks a qualifying tier and includes all reached gift rules", () =>
  harness(async ({ vite, render, click }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule(
      "/src/prototype/StorefrontWidget.tsx",
    );
    await render(StorefrontWidget, {
      ...base,
      tiers: base.tiers.map((t) => ({ ...t, recommended: t.quantity === 2 })),
      gifts: moduleFor("gifts", [rule("a", 2), rule("b", 3)]),
      offerPreview: { state: "ready", products },
    });
    const locked = document.querySelector('[data-rule-id="b"] button');
    assert.match(locked.getAttribute('aria-label'), /^Unlock Product b$/);assert.ok(locked.querySelector('svg'));assert.equal(locked.textContent,'');
    await click(locked);
    assert.ok(
      document.querySelector('[data-offer-kind="gifts"]'),
      "gift offer preview must render",
    );
    assert.equal(
      document.querySelectorAll(
        '[data-offer-kind="gifts"] [data-included="true"]',
      ).length,
      2,
    );
  }));
test("preview rejects stale revision, context and forged identities while preserving large string IDs", () =>
  harness(async ({ vite }) => {
    const { loadOfferPreview, OfferPreviewError } = await vite.ssrLoadModule(
      "/src/prototype/offer-preview-client.ts",
    );
    const id = "900719925474099312345";
    const selection = [{ productId: "a", variantIds: [id] }];
    const context = {
      marketId: "primary",
      currencyCode: "USD",
      locale: "zh-CN",
    };
    const dto = {
      version: 2,
      revision: "r2",
      locale: "zh-Hans",
      marketId: "primary",
      currencyCode: "USD",
      products: [
        { ...products[0], variants: [{ ...products[0].variants[0], id }] },
      ],
    };
    const result = await loadOfferPreview(selection, "r2", context, async () =>
      json(dto),
    );
    assert.equal(result[0].variants[0].id, id);
    for (const patch of [
      { revision: "r1" },
      { locale: "fr" },
      { marketId: "other" },
      { currencyCode: "EUR" },
    ])
      await assert.rejects(
        loadOfferPreview(selection, "r2", context, async () =>
          json({ ...dto, ...patch }),
        ),
        /Stale/,
      );
    assert.deepEqual(
      await loadOfferPreview(selection, "r2", context, async () =>
        json({
          ...dto,
          products: [{ ...products[0], identityVerified: false }],
        }),
      ),
      [],
    );
    await assert.rejects(
      loadOfferPreview(selection, "r2", context, async () =>
        json({ retryAfter: 2 }, 429, { "Retry-After": "7" }),
      ),
      (e) => e instanceof OfferPreviewError && e.retryAfter === 7,
    );
  }));
test("hook discards late responses after config/locale changes and respects Retry-After before retrying", () =>
  harness(async ({ vite, render }) => {
    const { useOfferPreview } = await vite.ssrLoadModule(
      "/src/prototype/offer-preview-client.ts",
    );
    let state;
    function Probe(props) {
      state = useOfferPreview(
        props.gifts,
        undefined,
        props.context,
        props.fetcher,
      );
      return React.createElement("div", null, state.state);
    }
    const pending = [];
    let calls = 0;
    const fetcher = async (_url, opts) => {
      calls++;
      const body = JSON.parse(opts.body);
      if (calls === 1)
        return new Promise((resolve) =>
          pending.push(() => resolve(json({ version: 2, ...body, products }))),
        );
      if (calls === 2)
        return json({ retryAfter: 1 }, 429, { "Retry-After": "1" });
      return json({ version: 2, ...body, products: [products[1]] });
    };
    const config = moduleFor("gifts", [rule("a")]);
    await render(Probe, { gifts: config, context: { locale: "en" }, fetcher });
    await render(Probe, {
      gifts: moduleFor("gifts", [rule("b")]),
      context: { locale: "fr" },
      fetcher,
    });
    await settle();
    assert.equal(calls, 2);
    assert.equal(state.state, "unavailable");
    await act(async () => {
      pending[0]();
      await new Promise((r) => setTimeout(r, 20));
    });
    assert.equal(state.state, "unavailable");
    await act(() => new Promise((r) => setTimeout(r, 300)));
    assert.equal(calls, 2, "must not retry before one second");
    await act(() => new Promise((r) => setTimeout(r, 800)));
    assert.equal(calls, 3);
    assert.equal(state.products[0].id, "b");
  }));
test("translation page edits both localized titles, preserves locale drafts, and saves explicit empty heading", () =>
  harness(async ({ vite, render, change, click }) => {
    const { Translations } = await vite.ssrLoadModule(
      "/src/prototype/Translations.tsx",
    );
    const saves = [];
    const saved = new Map();
    const fetcher = async (url, options = {}) => {
      if (String(url).includes("store-languages"))
        return json({ languages: ["en", "fr"], defaultLanguage: "en" });
      if (String(url).includes("/translations/")) {
        const translations = saved.get(url) ?? {
          "widget.gifts.title": String(url).endsWith("/fr")
            ? "Cadeaux"
            : "🎁 Free gifts with your order",
          "widget.bundles.title": "Frequently Bought Together",
        };
        if (options.method === "PUT") {
          const { changes, expected } = JSON.parse(options.body);
          for (const key of Object.keys(changes)) assert.equal(expected[key], translations[key]);
          saves.push([String(url), changes]);
          Object.assign(translations, changes);
          saved.set(url, translations);
        }
        return json({ translations });
      }
      return json({
        products: pickerProducts(),
        missingIds: [],
        nextPageInfo: null,
      });
    };
    await render(Translations, {
      shopId: "offer-title-test",
      fetcher,
      notify: () => {},
    });
    await settle();
    await settle();
    const gift = () =>
      [...document.querySelectorAll("textarea")].find((el) =>
        el.getAttribute("aria-label").includes("🎁 Free gifts"),
      );
    const bundle = () =>
      [...document.querySelectorAll("textarea")].find((el) =>
        el.getAttribute("aria-label").includes("Frequently Bought"),
      );
    assert.ok(gift());
    assert.ok(bundle());
    await change(gift(), "");
    await change(bundle(), "Pairs with your ritual");
    const language = document.querySelector(
      '[data-preview-control="language"] select',
    );
    await change(language, "fr");
    assert.equal(
      gift().value,
      "",
      "unsaved locale draft retained until SaveBar action",
    );
    await click(
      document.querySelector('[class*="translationSaveBar"] button:last-child'),
    );
    await settle();
    await settle();
    assert.equal(gift().value, "Cadeaux");
    await change(gift(), "Vos cadeaux");
    await change(language, "en");
    await click(
      document.querySelector('[class*="translationSaveBar"] button:last-child'),
    );
    await settle();
    assert.equal(gift().value, "");
    assert.equal(bundle().value, "Pairs with your ritual");
    assert.ok(
      document.querySelector('[data-offer-kind="gifts"]'),
      "translation preview shows gift module",
    );
    assert.equal(document.querySelector('[data-offer-kind="gifts"] h3'), null);
    assert.equal(
      document.querySelector('[data-offer-kind="bundles"] h3').textContent,
      "Pairs with your ritual",
    );
    assert.equal(saves[0][1]["widget.gifts.title"], "");
    assert.equal(saves[0][1]["widget.bundles.title"], "Pairs with your ritual");
  }));
test("429 cooldown survives draft changes so editing cannot retry before Retry-After", () =>
  harness(async ({ vite, render }) => {
    const { useOfferPreview } = await vite.ssrLoadModule(
      "/src/prototype/offer-preview-client.ts",
    );
    let state;
    let calls = 0;
    function Probe(p) {
      state = useOfferPreview(p.gifts, undefined, { locale: "en" }, p.fetcher);
      return React.createElement("div", null, state.state);
    }
    const fetcher = async (_url, opts) => {
      calls++;
      return calls === 1
        ? json({ retryAfter: 1 }, 429, { "Retry-After": "1" })
        : json({ version: 2, ...JSON.parse(opts.body), products });
    };
    await render(Probe, { gifts: moduleFor("gifts", [rule("a")]), fetcher });
    await settle();
    await render(Probe, { gifts: moduleFor("gifts", [rule("b")]), fetcher });
    await settle();
    assert.equal(calls, 1, "configuration edits must respect active cooldown");
    assert.equal(state.state, "unavailable");
  }));
test("unsafe aggregate accessory money fails unavailable without crashing or a free quote", () =>
  harness(async ({ vite, render }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule(
      "/src/prototype/StorefrontWidget.tsx",
    );
    const expensive = {
      ...products[0],
      variants: products[0].variants.map((v) => ({
        ...v,
        price: { ...v.price, amountMinor: Number.MAX_SAFE_INTEGER },
      })),
    };
    await render(StorefrontWidget, {
      ...base,
      gifts: moduleFor("gifts", [{ ...rule("a"), quantity: 2 }]),
      offerPreview: { state: "ready", products: [expensive] },
    });
    assert.equal(
      document.querySelector('[data-rule-id="a"]').dataset.included,
      "false",
    );
    assert.match(
      document.querySelector('[data-rule-id="a"]').textContent,
      /unavailable/i,
    );
  }));
test("offer picker retains paged choices and merchants edit real variant whitelists and device styles", () =>
  harness(async ({ vite, render, click, change }) => {
    const { OfferModulePanel } = await vite.ssrLoadModule(
      "/src/prototype/OfferModulePanel.tsx",
    );
    let current = defaultOfferModule("bundles");
    current.enabled = true;
    const requests = [];
    const fetcher = async (url) => {
      requests.push(String(url));
      const u = new URL(url, "http://localhost");
      if (u.searchParams.has("ids"))
        return json({
          products: pickerProducts().filter((p) =>
            u.searchParams.get("ids").split(",").includes(p.id),
          ),
          missingIds: [],
        });
      return json({
        products: [pickerProducts()[u.searchParams.has("page_info") ? 1 : 0]],
        nextPageInfo: u.searchParams.has("page_info") ? null : "page-two",
      });
    };
    function Form() {
      const [value, setValue] = React.useState(current);
      current = value;
      return React.createElement(OfferModulePanel, {
        kind: "bundles",
        value,
        onChange: setValue,
        tiers: base.tiers,
        locale: "en",
        fetcher,
        currencyCode: "USD",
        onDraftError: () => {},
      });
    }
    await render(Form, {});
    await click(document.querySelector("[aria-expanded]"));
    await settle();
    await click(
      [...document.querySelectorAll("button")].find(
        (b) => b.textContent === "Add products",
      ),
    );
    await settle();
    await click(
      document.querySelector('[role="dialog"] li input[type="checkbox"]'),
    );
    await click(
      [...document.querySelectorAll('[role="dialog"] button')].find(
        (b) => b.textContent === "Next",
      ),
    );
    await settle();
    await click(
      document.querySelector('[role="dialog"] li input[type="checkbox"]'),
    );
    await click(
      [...document.querySelectorAll('[role="dialog"] button')].find(
        (b) => b.textContent === "Select 2 items",
      ),
    );
    await settle();
    assert.equal(current.items.length, 2);
    assert.deepEqual(
      current.items.map((r) => r.allowedVariantIds),
      [
        ["as", "al"],
        ["bs", "bl"],
      ],
    );
    const variant = document.querySelector(
      'fieldset fieldset input[type="checkbox"]',
    );
    await click(variant);
    assert.deepEqual(current.items[0].allowedVariantIds, ["al"]);
    await click([...document.querySelectorAll('[role="tab"]')].find(button => button.textContent === "Style"));
    const style = document.querySelector('[data-offer-panel] [role="tabpanel"]');
    await click(
      [...document.querySelectorAll("[data-offer-panel] header button")].find(
        (b) => b.textContent === "Mobile",
      ),
    );
    await click(style.querySelector('[data-offer-carousel]'));
    assert.equal(current.style.mobile.layout.mode, "carousel");
    assert.equal(current.style.desktop.layout.mode, "grid");
    assert.equal(
      requests.some((u) => u.includes("page_info=page-two")),
      true,
    );
  }));
test("every supported admin locale supplies localized offer labels", () =>
  harness(async ({ vite }) => {
    const { offerText } = await vite.ssrLoadModule(
      "/src/prototype/offer-messages.ts",
    );
    const { APP_LOCALES } = await vite.ssrLoadModule(
      "/src/prototype/admin-locale.ts",
    );
    for (const locale of APP_LOCALES) {
      assert.ok(offerText(locale, "allEligible"));
      assert.ok(offerText(locale, "variants"));
      if (locale !== "en")
        assert.notEqual(
          offerText(locale, "allEligible"),
          offerText("en", "allEligible"),
          locale,
        );
    }
  }));
test("shopper preview uses storefront option copy and lists gifts plus selected bundles in the cart receipt", () =>
  harness(async ({ vite, render, click, change }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule(
      "/src/prototype/StorefrontWidget.tsx",
    );
    await render(StorefrontWidget, {
      ...base,
      translations: { "widget.choose_option": "Choisir une option" },
      gifts: moduleFor("gifts", [rule("a")]),
      bundles: moduleFor("bundles", [rule("b")]),
      offerPreview: { state: "ready", products },
    });
    await click(
      document.querySelector(
        '[data-offer-kind="bundles"] [data-rule-id="b"]',
      ),
    );
    const gift = document.querySelector('[data-offer-kind="gifts"]');
    assert.doesNotMatch(gift.textContent, /Choisir une option/);
    assert.match(gift.querySelector("select").getAttribute("aria-label"), /Choisir une option/);
    assert.doesNotMatch(gift.textContent, /Allowed variants/);
    const receipt = document.querySelector("[data-offer-receipt]");
    assert.ok(receipt);
    assert.match(receipt.textContent, /🎁 Product a.*s/);
    assert.doesNotMatch(receipt.firstElementChild.textContent, /×/);
    assert.match(receipt.textContent, /Bundled products.*Product b.*s.*1/);

    await change(gift.querySelector('select'), 'al');
    await change(document.querySelector('[data-rule-id="b"] select'), 'bl');
    assert.deepEqual([...receipt.querySelectorAll('[data-receipt-variant]')].map(el => el.textContent), ['l', 'l × 1']);
    await click(document.querySelector('[data-rule-id="b"]'));
    assert.equal(receipt.querySelector('[data-offer-receipt-kind="bundles"]'), null);
  }));
test("campaign editor device controls preserve selected bundles and variants", () =>
  harness(async ({ vite, render, click, change }) => {
    const { CampaignEditor } = await vite.ssrLoadModule(
      "/src/prototype/CampaignEditor.tsx",
    );
    const main = { ...pickerProducts()[0], id: "main", title: "Main serum" };
    const fetcher = async (url, opts = {}) => {
      if (String(url).includes("/markets"))
        return json({
          shopCurrencyCode: "USD",
          markets: [
            {
              id: "primary",
              name: "Primary",
              enabled: true,
              primary: true,
              currencyCode: "USD",
              regionCodes: ["US"],
              defaultLocale: "en",
            },
          ],
        });
      if (String(url).includes("/products"))
        return json({
          products: String(url).includes("ids=")
            ? [main, ...pickerProducts()]
            : [main],
          missingIds: [],
          nextPageInfo: null,
        });
      if (/offer-preview|\/(gifts|bundles)\/preview/.test(String(url)))
        return json({ version: 2, ...JSON.parse(opts.body), products });
      if (String(url).includes("market-prices"))
        return json({
          prices: [
            { countryCode: "US", amountMinor: 1000, currencyCode: "USD" },
          ],
        });
      return json({ translations: {}, state:'clear', conflicts:[] });
    };
    const campaign = {
      id: "device",
      name: "Draft",
      discountName: "Sale",
      scope: { kind: "products", productIds: ["main"], excludedProductIds: [] },
      status: "Draft",
      tiers: base.tiers,
      startsAt: "2026-11-25T00:00:00.000Z",
      neverExpires: true,
      bundles: moduleFor("bundles", [rule("b")]),
    };
    await render(CampaignEditor, {
      campaign,
      campaigns: [],
      fetcher,
      notify: () => {},
      onSave: async () => {},
      onCancel: () => {},
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 350)));
    await settle();
    await click(
      document.querySelector(
        '[data-offer-kind="bundles"] [role="checkbox"]',
      ),
    );
    await change(
      document.querySelector('[data-offer-kind="bundles"] select'),
      "bl",
    );
    await click(
      document.querySelector(
        '[data-preview-control="device"] button:last-child',
      ),
    );
    assert.equal(
      document.querySelector(
        '[data-offer-kind="bundles"] [role="checkbox"]',
      ).getAttribute('aria-checked'),
      'true',
    );
    assert.equal(
      document.querySelector('[data-offer-kind="bundles"] select').value,
      "bl",
    );
  }));

test("large persisted gift quantities fail unavailable before expanding unit controls", () =>
  harness(async ({ vite, render }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule("/src/prototype/StorefrontWidget.tsx");
    for (const quantity of [4294967296, 1000000, Number.MAX_SAFE_INTEGER, 0, -1, 1.5]) {
      const gifts = moduleFor("gifts", [{ ...rule("a"), quantity }]);
      await render(StorefrontWidget, { ...base, gifts, offerPreview: { state: "ready", products } });
      const card = document.querySelector('[data-rule-id="a"]');
      assert.equal(card.dataset.included, "false");
      assert.match(card.textContent, /unavailable/i);
      assert.equal(card.querySelectorAll("select").length, 0);
      assert.equal(gifts.items[0].quantity, quantity, "preview must preserve merchant configuration");
    }
  }));

test("historical bundle quantity renders one variant slot and no shopper quantity input", () =>
  harness(async ({ vite, render, click }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule("/src/prototype/StorefrontWidget.tsx");
    for(const quantity of [3,4294967296]){
      await render(StorefrontWidget, {...base,bundles:moduleFor("bundles",[{...rule("a"),quantity}]),offerPreview:{state:"ready",products}});
      const card=()=>document.querySelector('[data-rule-id="a"]');
      if(card().getAttribute('aria-checked')==='false')await click(card());
      assert.equal(card().dataset.included,"true");assert.equal(card().querySelector('input[type="number"]'),null);assert.equal(card().querySelectorAll('select').length,1);
    }
  }));

test("locked bundle card checkbox unlocks and selects once while unready remains disabled", () =>
  harness(async ({vite,render,click})=>{
    const {StorefrontWidget}=await vite.ssrLoadModule("/src/prototype/StorefrontWidget.tsx");
    const props={...base,tiers:base.tiers.map(t=>({...t,recommended:t.quantity===2})),bundles:moduleFor("bundles",[rule("a",3)]),offerPreview:{state:"ready",products}};
    await render(StorefrontWidget,props);
    const card=()=>document.querySelector('[data-rule-id="a"]');
    assert.equal(card().getAttribute('role'),'checkbox');assert.ok(!card().querySelector('input[type="checkbox"]'));assert.equal(card().getAttribute('aria-checked'),'false');assert.equal(card().getAttribute('aria-disabled'),'true');assert.match(card().getAttribute('aria-label'),/Product a/);assert.ok(card().querySelector('[data-offer-lock]'));
    await click(card().querySelector('[data-offer-lock]'));assert.equal(card().getAttribute('aria-checked'),'true');assert.equal(card().dataset.included,'true');
    await click(card());assert.equal(card().getAttribute('aria-checked'),'false');
    await render(StorefrontWidget,{...props,offerPreview:{state:'loading',products:[]}});assert.equal(card().getAttribute('aria-disabled'),'true');
  }));

test("merchant controls use tier triggers and variants while gift quantity remains editable",()=>
 harness(async({vite,render,click})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
 for(const kind of ['bundles','gifts']){
 await render(OfferModulePanel,{key:kind,kind,value:moduleFor(kind,[rule('a')]),onChange:()=>{},tiers:base.tiers,locale:'en',fetcher:async()=>json({products:pickerProducts(),missingIds:[],nextPageInfo:null}),currencyCode:'USD',onDraftError:()=>{}});
 await click(document.querySelector('[aria-expanded]'));await settle();
 const quantityLabels=[...document.querySelectorAll('[data-offer-panel] label')].filter(l=>l.firstChild?.textContent==='Quantity');
 assert.equal(quantityLabels.length,kind==='gifts'?1:0);assert.ok(![...document.querySelectorAll('label')].some(l=>l.textContent.includes('Main product quantity')));assert.ok(document.querySelector('[data-offer-trigger]'));
 }
 }));

test("picker deselection clears removed drafts and keeps retained rule errors", () =>
  harness(async ({ vite, render, click, change }) => {
    const { OfferModulePanel } = await vite.ssrLoadModule("/src/prototype/OfferModulePanel.tsx");
    let current;
    const fetcher = async () => json({ products: pickerProducts(), missingIds: [], nextPageInfo: null });
    function Form() {
      const [value, setValue] = React.useState(moduleFor("bundles", [
        { ...rule("a"), discountType: "percentage" },
        { ...rule("b"), discountType: "percentage" },
      ]));
      const [error, setError] = React.useState("");
      current = value;
      return React.createElement(React.Fragment, null,
        React.createElement(OfferModulePanel, { kind: "bundles", value, onChange: setValue,
          tiers: base.tiers, locale: "en", fetcher, currencyCode: "USD", onDraftError: setError }),
        React.createElement("output", { id: "draft-error" }, error));
    }
    await render(Form, {});
    await click(document.querySelector("[aria-expanded]"));
    await settle();
    const drafts = () => document.querySelectorAll('[data-offer-panel] input[inputmode="decimal"]');
    const choose = async (index, count) => {
      await click([...document.querySelectorAll("button")].find(b => b.textContent === "Add products"));
      await settle();
      await click(document.querySelectorAll('[role="dialog"] li input[type="checkbox"]')[index]);
      await click([...document.querySelectorAll('[role="dialog"] button')].find(b => b.textContent === `Select ${count} item${count === 1 ? "" : "s"}`));
      await settle();
    };
    await change(drafts()[0], "invalid-a");
    assert.ok(document.querySelector("#draft-error").textContent);
    await choose(0, 1);
    assert.deepEqual(current.items.map(r => r.productId), ["b"]);
    assert.equal(document.querySelector("#draft-error").textContent, "", "removed invalid rule must not block save");
    await choose(0, 2);
    assert.ok([...drafts()].every(input => input.value !== "invalid-a"));
    await change(drafts()[0], "invalid-b");
    await change(drafts()[1], "invalid-a-again");
    await choose(0, 1);
    assert.deepEqual(current.items.map(r => r.productId), ["b"]);
    assert.ok(document.querySelector("#draft-error").textContent, "retained invalid rule must still block save");
    await change(drafts()[0], "10");
    assert.equal(document.querySelector("#draft-error").textContent, "");
  }));

test("unsafe aggregate quote exposes no partial accessory quantity or cart lines", () =>
  harness(async ({ vite, render }) => {
    const { useOfferSelection } = await vite.ssrLoadModule("/src/prototype/offer-selection.ts");
    let selection;
    const expensive = products.slice(0, 2).map(product => ({
      ...product,
      variants: product.variants.map(variant => ({
        ...variant,
        price: { ...variant.price, amountMinor: Number.MAX_SAFE_INTEGER },
      })),
    }));
    function Probe() {
      selection = useOfferSelection({
        gifts: moduleFor("gifts", [rule("a"), rule("b")]),
        preview: { state: "ready", products: expensive },
        tiers: base.tiers,
        mainQuantity: 4,
        currencyCode: "USD",
      });
      return null;
    }
    await render(Probe, {});
    assert.equal(selection.safe, false);
    assert.equal(selection.quantity, 0);
    assert.deepEqual(selection.lines, []);
    assert.equal(selection.original, 0);
    assert.equal(selection.discounted, 0);
  }));

test('React filters only the current main product and keeps other accessories eligible',()=>harness(async({vite,render,click})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 const gifts=moduleFor('gifts',[rule('a'),rule('b',3)]),bundles=moduleFor('bundles',[rule('c')]);
 const props={...base,campaignProduct:{...products[0],variants:products[0].variants.map(v=>({...v,price:10}))},gifts,bundles,offerPreview:{state:'ready',products}};
 await render(StorefrontWidget,props);assert.ok(!document.querySelector('[data-rule-id="a"]'));
 assert.ok(document.querySelector('[data-rule-id="b"]'));
 assert.equal(document.querySelector('[data-offer-kind="bundles"] [role="checkbox"]').getAttribute('aria-disabled'),'false');
 await render(StorefrontWidget,{...props,gifts:{...gifts,enabled:false}});const input=document.querySelector('[data-offer-kind="bundles"] [role="checkbox"]');assert.equal(input.getAttribute('aria-disabled'),'false');await click(input);assert.equal(input.getAttribute('aria-checked'),'true');
}));

test('rechecking a previously chosen locked bundle unlocks and retains that explicit choice',()=>harness(async({vite,render,click})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 await render(StorefrontWidget,{...base,bundles:moduleFor('bundles',[rule('a',3)]),offerPreview:{state:'ready',products}});
 const input=()=>document.querySelector('[data-rule-id="a"][role="checkbox"]');await click(input());assert.equal(input().getAttribute('aria-checked'),'true');
 await click([...document.querySelectorAll('[role="radio"], button')].find(b=>b.textContent.includes('Two')));assert.equal(input().getAttribute('aria-checked'),'false');
 await click(document.querySelector('[data-rule-id="a"] [data-offer-lock]'));assert.equal(input().getAttribute('aria-checked'),'true');
}));


test('visual and disabled draft edits preserve canonical enabled price demand',()=>harness(async({vite,render})=>{
 const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');let calls=0,state;
 function Probe(p){state=useOfferPreview(p.gifts,p.bundles,p.context,p.fetcher);return null;}
 const fetcher=async(_,opts)=>{calls++;return json({version:2,...JSON.parse(opts.body),products});};
 const gifts=moduleFor('gifts',[rule('a'),rule('b')]),bundles={...moduleFor('bundles',[rule('c')]),enabled:false};
 const props={gifts,bundles,context:{marketId:'primary',currencyCode:'USD',countryCode:'US',locale:'en'},fetcher};
 await render(Probe,props);await settle();assert.equal(calls,1);
 const styled=structuredClone(gifts);styled.style.desktop.layout.columns=3;styled.items[0].label='Visual only';styled.items.reverse();styled.items[0].allowedVariantIds.reverse();
 await render(Probe,{...props,gifts:styled,bundles:{...bundles,items:[]}});await settle();assert.equal(calls,1,'visual/reorder/disabled drafts must reuse prices');assert.equal(state.state,'ready');
 await render(Probe,{...props,context:{...props.context,countryCode:'CA'}});await settle();assert.equal(calls,2);
 await render(Probe,{...props,gifts:moduleFor('gifts',[rule('c')])});await settle();assert.equal(calls,3);
}));

test('self-filtered accessory Product retains main tier prices in React preview',()=>harness(async({vite,render})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 const props={...base,tiers:base.tiers.map(t=>({...t,discountPercent:50})),campaignProduct:{...pickerProducts()[0],variants:pickerProducts()[0].variants.map(v=>({...v,price:10}))},gifts:moduleFor('gifts',[rule('a')]),offerPreview:{state:'ready',products}};
 await render(StorefrontWidget,props);assert.equal(document.querySelector('[data-offer-summary]'),null);assert.ok(!document.querySelector('[data-rule-id="a"]'));
}));

test('bundle market amounts reuse authenticated markets and Settings Style tabs',()=>harness(async({vite,render,click,change})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');let current=moduleFor('bundles',[{...rule('a'),discountType:'fixed_amount',discountValue:100}]),draftError='';
 const market={id:'jp',name:'Japan',enabled:true,currencyCode:'JPY',regionCurrencyCodes:['JPY'],specifiedAmountSupported:true};
 const mixed={...market,id:'mixed',name:'Mixed',currencyCode:null,regionCurrencyCodes:['USD','CAD'],specifiedAmountSupported:false};
 function Form(){const [value,setValue]=React.useState(current);current=value;return React.createElement(OfferModulePanel,{kind:'bundles',value,onChange:setValue,tiers:base.tiers,locale:'en',currencyCode:'USD',fetcher,markets:{state:'ready',data:{shopCurrencyCode:'USD',markets:[market,mixed]}},onRetryMarkets:()=>{},onDraftError:e=>{draftError=e;}});}
 const fetcher=async()=>json({products:pickerProducts(),missingIds:[]});await render(Form,{});await click(document.querySelector('[aria-expanded]'));await settle();
 assert.equal(document.querySelectorAll('[role="tab"]').length,2);assert.equal(document.querySelector('[role="tab"][aria-selected="true"]').textContent,'Settings');
 const mode=document.querySelector('[data-offer-market="jp"] select');assert.ok(mode,'merchant market mode is available');assert.equal(document.querySelector('[data-offer-market="mixed"] select').disabled,true);
 await change(mode,'specified_amount');const amount=document.querySelector('[data-offer-market="jp"] input');await change(amount,'123');assert.deepEqual(current.items[0].marketOverrides.jp,{mode:'specified_amount',currencyCode:'JPY',amountMinor:123});
 await change(amount,'123.5');assert.ok(draftError);assert.equal(current.items[0].marketOverrides.jp.amountMinor,123);
 await change(amount,'9007199254740992');assert.ok(draftError);await change(amount,'200');assert.equal(draftError,'');
 await click([...document.querySelectorAll('[role="tab"]')].find(e=>e.textContent==='Style'));assert.equal(document.querySelector('[data-offer-market]'),null);assert.ok(document.querySelector('[role="tabpanel"] label'));
 await click([...document.querySelectorAll('[role="tab"]')].find(e=>e.textContent==='Settings'));assert.equal(document.querySelector('[data-offer-market="jp"] input').value,'200');
 const discount=[...document.querySelectorAll('label')].find(l=>l.firstChild?.textContent==='Discount type').querySelector('select');await change(discount,'fixed_price');assert.equal(current.items[0].marketOverrides,undefined);
}));

test('React carousel buttons follow actual scroll boundaries and nested keys remain native',()=>harness(async({vite,render,click})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');const bundles=moduleFor('bundles',[rule('a'),rule('b'),rule('c')]);bundles.style.desktop.layout.mode='carousel';
 await render(StorefrontWidget,{...base,bundles,offerPreview:{state:'ready',products}});await click(document.querySelector('[data-offer-kind="bundles"] [role="checkbox"]'));const track=document.querySelector('[data-offer-kind="bundles"] [role="region"]');
 Object.defineProperties(track,{clientWidth:{value:300},scrollWidth:{value:900},scrollLeft:{value:0,writable:true}});await act(()=>track.dispatchEvent(new window.Event('scroll',{bubbles:true})));
 const buttons=document.querySelectorAll('[data-offer-kind="bundles"] button');assert.equal(buttons[0].disabled,true);assert.equal(buttons[1].disabled,false);
 track.scrollLeft=600;await act(()=>track.dispatchEvent(new window.Event('scroll',{bubbles:true})));assert.equal(buttons[0].disabled,false);assert.equal(buttons[1].disabled,true);
 const select=track.querySelector('select'),e=new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true});select.dispatchEvent(e);assert.equal(e.defaultPrevented,false);
}));

test('market draft errors stay isolated and removed rules clear only owned errors',()=>harness(async({vite,render,click,change})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');let current=moduleFor('bundles',['a','b'].map(id=>({...rule(id),discountType:'fixed_price',discountValue:100}))),error='';
 const markets={state:'ready',data:{shopCurrencyCode:'USD',markets:['jp','ca'].map(id=>({id,name:id,enabled:true,currencyCode:id==='jp'?'JPY':'CAD',regionCurrencyCodes:[],specifiedAmountSupported:true}))}};
 const fetcher=async()=>json({products:pickerProducts(),missingIds:[]});function Form(){const [value,setValue]=React.useState(current);current=value;return React.createElement(OfferModulePanel,{kind:'bundles',value,onChange:setValue,tiers:base.tiers,locale:'en',fetcher,currencyCode:'USD',markets,onDraftError:e=>error=e});}
 await render(Form,{});await click(document.querySelector('[aria-expanded]'));await settle();
 const rules=()=>[...document.querySelectorAll('[data-offer-panel] fieldset')].filter(el=>el.querySelector('[data-offer-market]'));
 const mode=(i,id)=>rules()[i].querySelector(`[data-offer-market="${id}"] select`),amount=(i,id)=>rules()[i].querySelector(`[data-offer-market="${id}"] input`);
 await change(mode(0,'jp'),'specified_amount');await change(amount(0,'jp'),'1.1');await change(mode(0,'ca'),'specified_amount');await change(amount(0,'ca'),'2.25');assert.ok(error,'valid CA cannot clear invalid JP');
 await change(mode(1,'jp'),'specified_amount');await change(amount(1,'jp'),'3.5');
 await click(rules()[0].querySelector('[data-offer-remove]'));await click([...document.querySelectorAll('[role="dialog"] button')].find(button=>button.textContent==='Confirm'));assert.equal(current.items.length,1);assert.ok(error,'removing A retains B market error');
 await change(amount(0,'jp'),'300');assert.equal(error,'');assert.equal(current.items[0].marketOverrides.jp.amountMinor,300);
 await change(mode(0,'ca'),'specified_amount');assert.ok(error,'empty specified draft blocks saving');await change(mode(0,'ca'),'auto_convert');assert.equal(error,'');
}));


test('offer refinement: disabled module expands independently from enable switch',()=>harness(async({vite,render,click})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');let current=defaultOfferModule('gifts');
 function Form(){const[value,setValue]=React.useState(current);current=value;return React.createElement(OfferModulePanel,{kind:'gifts',value,onChange:setValue,tiers:base.tiers,locale:'en',fetcher:async()=>json({products:[],missingIds:[]}),currencyCode:'USD',onDraftError:()=>{}});}
 await render(Form,{});await click(document.querySelector('[aria-expanded]'));assert.ok(document.querySelector('[role="tabpanel"]'));assert.equal(current.enabled,false);
 await click(document.querySelector('[role="switch"]'));await click(document.querySelector('[role="switch"]'));assert.ok(document.querySelector('[role="tabpanel"]'));assert.equal(current.enabled,false);
}));
test('offer refinement: six variants use selected-variant dialog while five stay inline',()=>harness(async({vite,render,click})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
 for(const count of [5,6]){
 const variants=Array.from({length:count},(_,i)=>({id:'v'+i,title:'Size '+i,options:[{name:'Size',value:String(i)}]}));let current=moduleFor('gifts',[{...rule('a'),allowedVariantIds:variants.map(v=>v.id)}]);
 function Form(){const[value,setValue]=React.useState(current);current=value;return React.createElement(OfferModulePanel,{kind:'gifts',value,onChange:setValue,tiers:base.tiers,locale:'zh-Hans',fetcher:async()=>json({products:[{id:'a',title:'Product a',variants}],missingIds:[]}),currencyCode:'USD',onDraftError:()=>{}});}
 await render(Form,{key:count});await click(document.querySelector('[aria-expanded]'));await settle();const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('查看已选择的款式'));
 if(count===5){assert.equal(b,undefined);assert.equal(document.querySelectorAll('[data-variant-list] input').length,5);}else{assert.ok(b);assert.match(b.textContent,/6/);await click(b);assert.match(document.querySelector('[role="dialog"]').textContent,/Size 5/);await click(document.querySelector('[role="dialog"] input'));assert.equal(current.items[0].allowedVariantIds.length,5);}
 }
}));
test('offer refinement: trigger presets show live tiers and save real tier IDs',()=>harness(async({vite,render,click,change})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');let current=moduleFor('gifts',[rule('a')]);
 function Form(){const[value,setValue]=React.useState(current);current=value;return React.createElement(OfferModulePanel,{kind:'gifts',value,onChange:setValue,tiers:base.tiers,locale:'en',fetcher:async()=>json({products:pickerProducts(),missingIds:[]}),currencyCode:'USD',onDraftError:()=>{}});}
 await render(Form,{});await click(document.querySelector('[aria-expanded]'));await settle();const s=document.querySelector('[data-offer-trigger]');assert.ok(s);assert.match(s.textContent,/Two/);assert.match(s.textContent,/Four/);await change(s,'from:t2');assert.deepEqual(current.items[0].trigger,{type:'tiers',tierIds:['t2','t4']});await change(s,'only:t4');assert.deepEqual(current.items[0].trigger,{type:'tiers',tierIds:['t4']});
}));
test('offer refinement: thumbnails and color-popover opacity persist independently from typography',()=>harness(async({vite,render,click,change})=>{
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');let current=defaultOfferModule('gifts').style.desktop;
 function Form(){const[value,setValue]=React.useState(current);current=value;return React.createElement(OfferStyleEditor,{value,onChange:setValue,locale:'en'});}
 await render(Form,{});const grid=document.querySelector('input[value="grid"]');assert.ok(grid);await click(grid);assert.equal(current.layout.cardLayout,'grid');assert.equal(current.layout.columns,2);await click(document.querySelector('[data-offer-carousel]'));assert.equal(current.layout.mode,'carousel');assert.equal(current.layout.cardLayout,'grid');const color=document.querySelector('summary[aria-label="Section title color"]');assert.ok(color);await click(color);const alpha=document.querySelector('input[aria-label="Section title opacity"]');assert.ok(alpha);await change(alpha,'50');assert.match(current.colors.sectionTitle,/80$/i);assert.ok(alpha.closest('details'));assert.equal(document.querySelectorAll('[data-offer-font] input[type="number"]').length,6);
}));
test('offer refinement: unpriced known variants allow simulated checkbox choice without valid quote',()=>harness(async({vite,render,click})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');await render(StorefrontWidget,{...base,bundles:moduleFor('bundles',[rule('a')]),offerPreview:{state:'ready',products:[{...products[0],available:false,reason:'unsupported_market',variants:products[0].variants.map(v=>({...v,available:true,availability:'available',price:null}))}]}});const card=()=>document.querySelector('[data-rule-id="a"]');assert.equal(card().getAttribute('aria-disabled'),'false');await click(card());assert.equal(card().getAttribute('aria-checked'),'true');assert.equal(card().dataset.included,'false');assert.equal(document.querySelector('[data-offer-summary]'),null);await click(card());assert.equal(card().getAttribute('aria-checked'),'false');
}));
test('offer refinement: hide sold-out variants and replace sold-out selections with first available',()=>harness(async({vite,render,change,click})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');const props={...base,bundles:moduleFor('bundles',[rule('a')])};await render(StorefrontWidget,{...props,offerPreview:{state:'ready',products}});const card=()=>document.querySelector('[data-rule-id="a"]');assert.equal(card().textContent.split('Product a').length-1,1);await click(card());await change(card().querySelector('select'),'al');const stock={...products[0],variants:products[0].variants.map(v=>({...v,available:v.id==='as',availability:v.id==='as'?'available':'sold_out'}))};await render(StorefrontWidget,{...props,offerPreview:{state:'ready',products:[stock]}});assert.equal(card().querySelector('[data-offer-variant-value]').textContent,'s');assert.equal(card().querySelectorAll('select').length,0);await render(StorefrontWidget,{...props,offerPreview:{state:'ready',products:[{...stock,available:false,variants:stock.variants.map(v=>({...v,available:false,availability:'sold_out'}))}]}});assert.equal(card(),null);
}));

test('offer refinement: HEX replacement does not reuse a stale spectrum hue',()=>harness(async({vite,render,change})=>{
 const{OfferColorPicker}=await vite.ssrLoadModule('/src/prototype/OfferColorPicker.tsx');let current='#FF0000';
 function Form(){const[value,setValue]=React.useState(current);current=value;return React.createElement(OfferColorPicker,{name:'Test',value,onChange:setValue,fallback:'#FFFFFF',locale:'en',open:true,onOpen:()=>{}});}
 await render(Form,{});await change(document.querySelector('[aria-label="Test hue"]'),'120');await change(document.querySelector('[aria-label="Test hex"]'),'#0000FF');
 const spectrum=document.querySelector('[role="slider"]');spectrum.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100});spectrum.setPointerCapture=()=>{};
 const{Simulate}=await import('react-dom/test-utils');await act(()=>Simulate.pointerDown(spectrum,{clientX:100,clientY:0,pointerId:1}));assert.equal(current,'#0000FF');
}));

test('offer refinement: style controls preserve rendered fallback colors and font sizes',()=>harness(async({vite,render,change})=>{
 const{OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');let current={...defaultOfferModule('gifts').style.desktop,colors:{text:'#123456'}};
 function Form(){const[value,setValue]=React.useState(current);current=value;return React.createElement(OfferStyleEditor,{value,onChange:setValue,locale:'en'});}
 await render(Form,{});assert.equal(document.querySelector('[aria-label="Section title size"]').value,'16');assert.equal(document.querySelector('[aria-label="Badge size"]').value,'11');assert.match(document.querySelector('summary[aria-label="Section title color"]').textContent,/#123456/i);assert.match(document.querySelector('summary[aria-label="Badge text color"]').textContent,/#ffffff/i);await change(document.querySelector('[aria-label="Section title weight"]'),'700');assert.equal(current.typography.sectionTitle.sizePx,16);
}));

test('offer refinement: switching multi-select preview to single keeps only the greatest saving checked',()=>harness(async({vite,render,click})=>{
 const{StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');const bundles=moduleFor('bundles',[{...rule('a'),discountType:'percentage',discountValue:1000},{...rule('b'),discountType:'percentage',discountValue:5000}]);bundles.selectionMode='multiple';
 const props={...base,offerPreview:{state:'ready',products},bundles};await render(StorefrontWidget,props);await click(document.querySelector('[data-rule-id="a"][role="checkbox"]'));await click(document.querySelector('[data-rule-id="b"][role="checkbox"]'));await render(StorefrontWidget,{...props,bundles:{...bundles,selectionMode:'single'}});assert.equal(document.querySelector('[data-rule-id="a"][role="checkbox"]').getAttribute('aria-checked'),'false');assert.equal(document.querySelector('[data-rule-id="b"][role="checkbox"]').getAttribute('aria-checked'),'true');assert.equal(document.querySelectorAll('[data-offer-kind="bundles"] [data-included="true"]').length,1);
}));


test('compact three-column offer cards fit the desktop preview and collapse only when truly narrow', () => {
  assert.equal(effectiveOfferColumns(400, {columns:3,columnGapPx:8}), 3);
  assert.equal(effectiveOfferColumns(260, {columns:3,columnGapPx:8}), 2);
  assert.equal(effectiveOfferColumns(180, {columns:3,columnGapPx:8}), 1);
});
test('locked offer has full-card unlock control, no visible option caption, and prospective savings', () => harness(async({vite,render,click})=>{
  const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
  const bundles=moduleFor('bundles',[{...rule('a',3),discountType:'percentage',discountValue:2500,label:'Save 25%'}]);
  await render(StorefrontWidget,{...base,tiers:base.tiers.map(t=>({...t,recommended:t.quantity===2})),bundles,offerPreview:{state:'ready',products}});
  const card=document.querySelector('[data-rule-id="a"]');
  const lock=card.querySelector('[data-offer-lock]'); assert.ok(lock);assert.equal(lock.tagName,'BUTTON');assert.match(lock.getAttribute('aria-label'),/^Unlock Product a$/);assert.ok(lock.querySelector('svg'));assert.equal(lock.textContent,'');
  assert.equal(card.dataset.locked,'true');assert.doesNotMatch(card.textContent,/Choose an option|Unlock ·/);
  assert.match(card.querySelector('[data-offer-savings]').textContent,/2.50/);assert.match(card.querySelector('del').textContent,/10.00/);
  assert.equal(card.dataset.included,'false');await click(lock);
  assert.equal(document.querySelector('[data-rule-id="a"]').dataset.included,'true');assert.equal(document.querySelector('[data-offer-lock]'),null);
}));

test('preview incrementally loads variants and keeps existing products visible during additions',()=>harness(async({vite,render})=>{
 const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');let state,resolve;
 function Probe(p){state=useOfferPreview(p.gifts,undefined,p.context,p.fetcher);return null;}
 const requests=[];const fetcher=async(_,opts)=>{const body=JSON.parse(opts.body);requests.push(body.selection);if(requests.length===2)return new Promise(r=>resolve=()=>r(json({version:2,...body,products})));return json({version:2,...body,products});};
 const props={context:{locale:'en'},fetcher,gifts:moduleFor('gifts',[rule('a')])};
 await render(Probe,props);await settle();
 await render(Probe,{...props,gifts:moduleFor('gifts',[rule('a'),rule('b')])});
 assert.deepEqual(state.products.map(p=>p.id),['a'],'loaded product remains visible while new product loads');
 assert.deepEqual(requests[1],[{productId:'b',variantIds:['bs','bl']}]);
 await act(async()=>{resolve();});await settle();
 await render(Probe,props);await settle();assert.equal(requests.length,2,'removal makes no request');assert.deepEqual(state.products.map(p=>p.id),['a']);
 await render(Probe,{...props,gifts:moduleFor('gifts',[{...rule('a'),allowedVariantIds:['as']}])});await settle();assert.equal(requests.length,2);assert.deepEqual(state.products[0].variants.map(v=>v.id),['as']);
 await render(Probe,{...props,context:{locale:'fr'}});await settle();assert.equal(requests.length,3);
}));

test('preview cache expires prices and never shares them with a new authenticated fetcher',()=>harness(async({vite,render})=>{
 const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');let state;const requests=[];
 function Probe(p){state=useOfferPreview(p.gifts,undefined,{locale:'en'},p.fetcher);return null;}
 const fetcher=async(_,opts)=>{const body=JSON.parse(opts.body);requests.push(body.selection);return json({version:2,...body,products});};
 const props={gifts:moduleFor('gifts',[{...rule('a'),allowedVariantIds:['as']}]),fetcher};await render(Probe,props);await settle();
 await render(Probe,{...props,gifts:moduleFor('gifts',[rule('a')])});await settle();assert.deepEqual(requests[1],[{productId:'a',variantIds:['al']}]);assert.equal(state.products[0].variants.length,2);
 const now=Date.now;try{Date.now=()=>now()+6*60_000;await render(Probe,props);await settle();assert.deepEqual(requests[2],[{productId:'a',variantIds:['as']}]);assert.equal(state.products.length,1,'refreshed data remains usable');}finally{Date.now=now;}
 await render(Probe,{...props,fetcher:async()=>new Promise(()=>{})});assert.deepEqual(state.products,[],'new session cannot reuse cached prices');
}));

test('preview refreshes unchanged selections at TTL and recalculates expired variants after a long 429',()=>harness(async({vite,render})=>{
 const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');let state,offset=0;const requests=[],timers=[];
 const now=Date.now,timeout=globalThis.setTimeout;const started=now();Date.now=()=>started+offset;
 globalThis.setTimeout=(callback,delay,...args)=>delay>=1000?(timers.push({callback,delay}),{fake:true}):timeout(callback,delay,...args);
 function Probe(p){state=useOfferPreview(p.gifts,undefined,{locale:'en'},p.fetcher);return null;}
 const fetcher=async(_,opts)=>{const body=JSON.parse(opts.body);requests.push(body.selection);if(requests.length===3)return json({retryAfter:360},429,{'Retry-After':'360'});return json({version:2,...body,products});};
 const props={gifts:moduleFor('gifts',[rule('a')]),fetcher};
 try{
  await render(Probe,props);await settle();
  assert.ok(timers.some(t=>t.delay===300000),'successful preview schedules expiration refresh');
  offset=300001;await act(async()=>{timers.find(t=>t.delay===300000).callback();});await settle();assert.equal(requests.length,2);assert.deepEqual(state.products.map(p=>p.id),['a']);
  await render(Probe,{...props,gifts:moduleFor('gifts',[rule('a'),rule('b')])});await settle();assert.equal(state.state,'unavailable');assert.deepEqual(requests[2].map(p=>p.productId),['b']);
  offset+=360001;await act(async()=>{timers.find(t=>t.delay===360000).callback();});await settle();assert.deepEqual(requests[3].map(p=>p.productId),['a','b'],'retry reloads a whose cache expired during cooldown');assert.equal(state.state,'ready');assert.deepEqual(state.products.map(p=>p.id),['a','b']);
 }finally{Date.now=now;globalThis.setTimeout=timeout;}
}));

for (const omitRecoveredVariant of [false, true]) test(`preview reloads a cached variant that expires while another variant is loading (server omission: ${omitRecoveredVariant})`,()=>harness(async({vite,render})=>{
 const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');let state,offset=0,resolve;const requests=[];const now=Date.now;Date.now=()=>now()+offset;
 function Probe(p){state=useOfferPreview(p.gifts,undefined,{locale:'en'},p.fetcher);return null;}
 const fetcher=async(_,opts)=>{const body=JSON.parse(opts.body);requests.push(body.selection);if(requests.length===2)return new Promise(r=>resolve=()=>r(json({version:2,...body,products})));return json({version:2,...body,products:requests.length===3 && omitRecoveredVariant ? [] : products});};
 const props={gifts:moduleFor('gifts',[{...rule('a'),allowedVariantIds:['as']}]),fetcher};
 try{await render(Probe,props);await settle();offset=299000;await render(Probe,{...props,gifts:moduleFor('gifts',[rule('a')])});assert.deepEqual(requests[1],[{productId:'a',variantIds:['al']}]);offset=301000;await act(async()=>resolve());await settle();assert.deepEqual(requests[2],[{productId:'a',variantIds:['as']}],'expired old variant is loaded immediately');assert.deepEqual(state.products[0].variants.map(v=>v.id).sort(),omitRecoveredVariant?['al']:['al','as']);await settle();assert.equal(requests.length,3,'a truly omitted variant does not cause an immediate retry loop');}finally{Date.now=now;}
}));

test('receipt templates place the actual variant before or after merchant emoji', () =>
  harness(async ({ vite, render, click }) => {
    const { StorefrontWidget } = await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
    await render(StorefrontWidget, { ...base,
      translations: { 'widget.gifts.cart_label': '🎁 {product_title} {variant_name}', 'widget.bundles.cart_label': '{variant_name} {product_title} ✨' },
      gifts: moduleFor('gifts', [rule('a')]), bundles: moduleFor('bundles', [rule('b')]),
      offerPreview: { state: 'ready', products },
    });
    await click(document.querySelector('[data-offer-kind="bundles"] [data-rule-id="b"]'));
    const receipt = document.querySelector('[data-offer-receipt]');
    assert.match(receipt.textContent, /🎁 Product a s/);
    assert.match(receipt.textContent, /s Product b ✨ × 1/);
    assert.doesNotMatch(receipt.textContent, /\{variant_name\}/);
  }));

test('same Product and variant remain independent gift and bundle cards in preview',()=>harness(async({vite,render,click})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 const gifts=moduleFor('gifts',[rule('a')]);
 const bundles=moduleFor('bundles',[{...rule('a'),ruleId:'bundle-a',discountType:'percentage',discountValue:5000}]);
 await render(StorefrontWidget,{...base,gifts,bundles,offerPreview:{state:'ready',products}});
 const gift=()=>document.querySelector('[data-rule-id="a"]');
 const bundle=()=>document.querySelector('[data-rule-id="bundle-a"]');
 assert.ok(gift());assert.ok(bundle());assert.equal(gift().dataset.included,'true');
 await click(bundle());
 assert.equal(bundle().dataset.included,'true');assert.equal(gift().dataset.included,'true');
 await click(bundle());
 assert.equal(bundle().dataset.included,'false');assert.equal(gift().dataset.included,'true');
}));

for(const kind of ['gifts','bundles'])test(`${kind} reordering renumbers displayOrder with the visible order`,()=>harness(async({vite,render,click})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');let current;
 const fetcher=async()=>json({products:pickerProducts(),missingIds:[]});
 function Form(){const [value,setValue]=React.useState(moduleFor(kind,[rule('a'),rule('b')]));current=value;return React.createElement(OfferModulePanel,{kind,value,onChange:setValue,onDraftError:()=>{},tiers:base.tiers,locale:'en',fetcher,currencyCode:'USD'});}
 await render(Form,{});await click(document.querySelector('[aria-expanded]'));await settle();
 const handle=document.querySelector('[class*="tierDragHandle"]');assert.ok(handle);
 await act(async()=>handle.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true})));
 assert.deepEqual(current.items.map(r=>[r.ruleId,r.displayOrder]),[['b',0],['a',1]]);
 if(kind==='bundles') assert.deepEqual([...document.querySelectorAll('[data-offer-index]')].map(el=>el.parentElement.textContent.slice(0,12)),['#1 Product b','#2 Product a']);
}));

test('draft accessory products are hidden even with available priced variants',()=>harness(async({vite,render})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 await render(StorefrontWidget,{...base,bundles:moduleFor('bundles',[rule('a'),rule('b')]),offerPreview:{state:'ready',products:products.map(p=>({...p,status:p.id==='a'?'draft':'active'}))}});
 assert.ok(!document.querySelector('[data-rule-id="a"]'));
 assert.ok(document.querySelector('[data-rule-id="b"]'));
}));

test('editor retains unpublished product settings and annotates the rule legend',()=>harness(async({vite,render,click})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
 await render(OfferModulePanel,{kind:'bundles',value:moduleFor('bundles',[rule('a')]),onChange:()=>{},tiers:base.tiers,locale:'zh-Hans',fetcher:async()=>json({products:pickerProducts().map(p=>({...p,status:'unpublished'})),missingIds:[]}),currencyCode:'USD',onDraftError:()=>{}});
 await click(document.querySelector('[aria-expanded]'));await settle();
 assert.equal(document.querySelector('fieldset legend [data-product-unpublished]').textContent,'下架');
 assert.match(document.querySelector('fieldset legend [data-product-unpublished]').className,/soldOutBadge/);
 assert.ok(document.querySelector('fieldset button'));
}));

test('product selection dialog marks unpublished products without disabling selection',()=>harness(async({vite,render,click})=>{
 const {CampaignProductPicker}=await vite.ssrLoadModule('/src/prototype/CampaignProductPicker.tsx');
 await render(CampaignProductPicker,{mode:'dialog',selectedIds:[],onChange:()=>{},locale:'zh-Hans',fetcher:async()=>json({products:pickerProducts().map((p,i)=>({...p,status:i===0?'draft':'active'})),nextPageInfo:null})});
 await click(document.querySelector('button'));await settle();
 const rows=[...document.querySelectorAll('[role="dialog"] li label')];
 assert.match(rows[0].textContent,/Product a/);
 assert.equal(rows[0].querySelector('[data-product-unpublished]').textContent,'已下架');
 assert.ok(!rows[0].querySelector('input').disabled);
 assert.ok(!rows[1].textContent.includes('下架'));
}));

test('offer style exposes independent card border before selected border and previews its color',()=>harness(async({vite,render,click,change})=>{
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');
 for(const kind of ['gifts','bundles']){
 let current=defaultOfferModule(kind).style.desktop;
 function Form(){const[value,setValue]=React.useState(current);current=value;return React.createElement(OfferStyleEditor,{kind,value,onChange:setValue,locale:'en'});}
 await render(Form,{key:kind});
 const names=[...document.querySelectorAll('summary')].map(n=>n.getAttribute('aria-label'));
 assert.ok(names.indexOf('Card border color')>=0);
 assert.equal(names.indexOf('Selected card border color'),names.indexOf('Card border color')+1);
 await click(document.querySelector('summary[aria-label="Card border color"]'));
 await change(document.querySelector('input[aria-label="Card border hex"]'),'#123456');
 assert.equal(current.colors.border,'#123456');
 }
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');const bundles=moduleFor('bundles',[rule('a')]);bundles.style.desktop.colors={border:'#123456',selectedBorder:'#abcdef'};
 await render(StorefrontWidget,{...base,bundles,offerPreview:{state:'ready',products}});
 assert.equal(document.querySelector('[data-offer-kind="bundles"]').style.getPropertyValue('--offer-border'),'#123456');
}));

test('large accessory catalogs cannot starve a small product and publish completed batches immediately',()=>harness(async({vite,render})=>{
 const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');let state;const requests=[];
 const fetcher=async(_,opts)=>{const body=JSON.parse(opts.body);requests.push(body.selection);const size=body.selection.reduce((n,p)=>n+p.variantIds.length,0);assert.ok(size<=16,'bound each stock query batch');if(requests.length>1)return new Promise(()=>{});return json({version:2,...body,products:body.selection.map(p=>({id:p.productId,title:p.productId,identityVerified:true,available:true,variants:p.variantIds.map(id=>({id,available:true,availability:'available',price:{amountMinor:100,currencyCode:'USD',currencyDecimals:2}}))}))});};
 function Probe(){state=useOfferPreview(moduleFor('gifts',[{...rule('a'),allowedVariantIds:Array.from({length:96},(_,i)=>'a'+i)},rule('b')]),undefined,{locale:'en',currencyCode:'USD'},fetcher);return null;}
 await render(Probe,{});await settle();
 assert.deepEqual(requests[0],[{productId:'b',variantIds:['bs','bl']}]);
 assert.equal(state.state,'loading');assert.ok(state.products.some(p=>p.id==='b'&&p.available));
}));

for(const kind of ['gifts','bundles'])test(`${kind} rule removal requires confirmation and cancel preserves configuration`,()=>harness(async({vite,render,click})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');let current=moduleFor(kind,[rule('a'),rule('b')]);
 function Form(){const[value,setValue]=React.useState(current);current=value;return React.createElement(OfferModulePanel,{kind,value,onChange:setValue,onDraftError:()=>{},tiers:base.tiers,locale:'zh-Hans',currencyCode:'USD',fetcher:async()=>json({products:pickerProducts(),missingIds:[]})});}
 await render(Form,{});await click(document.querySelector('[aria-expanded]'));await settle();
 const before=structuredClone(current);const remove=document.querySelector('[data-offer-remove="a"]');assert.match(remove.closest('legend')?.textContent ?? '',/可选款式/);await click(remove);
 assert.match(document.querySelector('[role="dialog"]').textContent,kind==='gifts'?/确定是否删除.*Product a.*这个赠品/:/确定是否删除.*Product a.*这个捆绑商品/);assert.deepEqual(current,before);
 await click([...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='取消'));assert.deepEqual(current,before);
 await click(document.querySelector('[data-offer-remove="a"]'));await act(async()=>document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.ok(!document.querySelector('[role="dialog"]'));assert.deepEqual(current,before);
 await click(document.querySelector('[data-offer-remove="a"]'));await click([...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='确认'));assert.deepEqual(current.items.map(r=>r.ruleId),['b']);assert.equal(current.items[0].displayOrder,0);
}));

for(const kind of ['gifts','bundles'])test(`${kind} replacement retains rule settings and selects only new product variants`,()=>harness(async({vite,render,click})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');let current=moduleFor(kind,[{...rule('a'),quantity:kind==='gifts'?3:1,label:'Keep label',discountType:kind==='gifts'?'fixed_price':'fixed_amount',discountValue:kind==='gifts'?0:200},rule('b')]);const fetcher=async()=>json({products:pickerProducts(),missingIds:[],nextPageInfo:null});
 function Form(){const[value,setValue]=React.useState(current);current=value;return React.createElement(OfferModulePanel,{kind,value,onChange:setValue,onDraftError:()=>{},tiers:base.tiers,locale:'zh-Hans',currencyCode:'USD',fetcher});}
 await render(Form,{});await click(document.querySelector('[aria-expanded]'));await settle();const original=structuredClone(current.items[0]);
 await click(document.querySelector('[data-offer-replace="a"] button'));await settle();
 const labels=[...document.querySelectorAll('[role="dialog"] li label')];assert.ok(document.querySelector('[data-offer-replace="a"]').closest('legend'));const excluded=labels.find(l=>l.textContent.startsWith('Product b'));assert.ok(excluded.querySelector('input').disabled);assert.match(excluded.textContent,/已存在/);assert.equal(excluded.closest('li').dataset.pickerExcluded,'true');
 await click(labels.find(l=>l.textContent==='Product c').querySelector('input'));assert.equal(current.items[0].productId,'a');
 await click([...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='取消'));assert.deepEqual(current.items[0],original);
 await click(document.querySelector('[data-offer-replace="a"] button'));await settle();await click([...document.querySelectorAll('[role="dialog"] li label')].find(l=>l.textContent==='Product c').querySelector('input'));
 await click([...document.querySelectorAll('[role="dialog"] footer button')].at(-1));await settle();
 assert.deepEqual(current.items[0],{...original,productId:'c',allowedVariantIds:['cs','cl']});assert.equal(current.items[1].productId,'b');
}));

test('replacement picker defers catalog requests until opened',()=>harness(async({vite,render,click})=>{
 const {CampaignProductPicker}=await vite.ssrLoadModule('/src/prototype/CampaignProductPicker.tsx');let reads=0,changes=0;
 await render(CampaignProductPicker,{mode:'dialog',lazy:true,selectionLimit:1,selectedIds:['a'],onChange:()=>changes++,locale:'en',fetcher:async()=>{reads++;return json({products:pickerProducts(),missingIds:[],nextPageInfo:null});}});
 assert.equal(reads,0);await click(document.querySelector('button'));await settle();assert.ok(reads>0);
 await click([...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='Cancel'));assert.equal(changes,0);
}));
test('TTL refresh keeps metadata but excludes expired prices and style changes do not refetch',()=>harness(async({vite,render})=>{
 const {useOfferPreview}=await vite.ssrLoadModule('/src/prototype/offer-preview-client.ts');let state,selection,offset=0,resolve,calls=0;const timers=[];
 const now=Date.now,timeout=globalThis.setTimeout;Date.now=()=>now()+offset;globalThis.setTimeout=(cb,delay,...args)=>delay>=1000?(timers.push({cb,delay}),{fake:true}):timeout(cb,delay,...args);
 const fetcher=async(_,opts)=>{const body=JSON.parse(opts.body);calls++;return calls===1?json({version:2,...body,products}):new Promise(r=>resolve=()=>r(json({version:2,...body,products})));};
 function Probe({gifts,context={locale:'en'}}){state=useOfferPreview(gifts,undefined,context,fetcher);return null;}
 const gifts=moduleFor('gifts',[rule('a')]);try{
  await render(Probe,{gifts});await settle();await render(Probe,{gifts:{...gifts,style:{...gifts.style,desktop:{...gifts.style.desktop,colors:{lockedText:'#123456'}}}}});assert.equal(calls,1);
  offset=300001;await act(async()=>{timers.find(t=>t.delay>290000 && t.delay<=300000).cb();});await settle();assert.equal(state.state,'loading');assert.equal(state.products[0].title,'Product a');assert.equal(state.products[0].stale,true);assert.equal(state.products[0].variants[0].price,null);
  await act(async()=>resolve());await settle();assert.equal(state.products[0].stale,undefined);
  await render(Probe,{gifts,context:{locale:'en',marketId:'other'}});assert.deepEqual(state.products,[]);
 }finally{Date.now=now;globalThis.setTimeout=timeout;}
}));

test('adding tiers while accessory panels are closed preserves from-tier conditions through tier six',()=>harness(async({vite,render,click,change})=>{
 const {CampaignEditor}=await vite.ssrLoadModule('/src/prototype/CampaignEditor.tsx');const initial=[1,2,3,4].map(quantity=>({tierId:'t'+quantity,quantity,label:'Tier '+quantity,discountPercent:0}));
 const gifts=moduleFor('gifts',[{...rule('a'),trigger:{type:'tiers',tierIds:['t2','t3','t4']}}]),bundles=moduleFor('bundles',[{...rule('b'),trigger:{type:'tiers',tierIds:['t3','t4']}}]);
 const fetcher=async(url,opts={})=>String(url).includes('/markets')?json({shopCurrencyCode:'USD',markets:[]}):String(url).includes('/products')?json({products:pickerProducts(),missingIds:[],nextPageInfo:null}):String(url).includes('/preview')?json({version:2,...JSON.parse(opts.body),products}):json({translations:{},state:'clear',conflicts:[]});
 await render(CampaignEditor,{campaign:{id:'draft',name:'Draft',discountName:'Savings',status:'Draft',scope:{kind:'products',productIds:['main'],excludedProductIds:[]},tiers:initial,startsAt:'2026-11-25T00:00:00.000Z',neverExpires:true,gifts,bundles},campaigns:[],fetcher,notify(){},onCancel(){},onSave:async()=>{}});await settle();
 const add=[...document.querySelectorAll('button')].find(el=>el.textContent==='Add tier');assert.ok(add);await click(add);await click(add);
 for(const [kind,anchor,count]of [['gifts','t2',5],['bundles','t3',4]]){const panel=document.querySelector(`[data-offer-panel="${kind}"]`);await click(panel.querySelector('[aria-controls^="offer-config-"]'));await settle();const select=panel.querySelector('[data-offer-trigger]');assert.equal(select.value,'from:'+anchor);await change(select,'custom');assert.equal(panel.querySelectorAll('fieldset:has(> legend) > label > input[type="checkbox"]:checked').length,count);}
}));

test('empty enabled offers show actionable validation and link to the module that needs attention',()=>harness(async({vite,render,click})=>{
 const {CampaignEditor}=await vite.ssrLoadModule('/src/prototype/CampaignEditor.tsx');let saves=0;const notices=[];window.requestAnimationFrame=callback=>window.setTimeout(callback,0);window.cancelAnimationFrame=id=>window.clearTimeout(id);
 const fetcher=async url=>String(url).includes('/markets')?json({shopCurrencyCode:'USD',markets:[]}):json({products:pickerProducts(),missingIds:[],translations:{},state:'clear',conflicts:[]});
 await render(CampaignEditor,{campaign:{id:'draft',name:'Draft',discountName:'Savings',status:'Draft',scope:{kind:'products',productIds:['main'],excludedProductIds:[]},tiers:base.tiers,startsAt:'2026-11-25T00:00:00.000Z',neverExpires:true,bundles:defaultOfferModule('bundles')},campaigns:[],fetcher,notify:message=>notices.push(message),onCancel(){},onSave:async()=>saves++});await settle();
 await click(document.querySelector('[data-offer-panel="bundles"] [role="switch"]'));await click(document.querySelector('[class*="editorSaveBar"] button:last-child'));await settle();assert.equal(saves,0);assert.match(notices.at(-1),/add at least one product/i);assert.doesNotMatch(document.body.textContent,/bundles\.items/);assert.equal(document.querySelector('[class*="errorSummary"] a').getAttribute('href'),'#offer-bundles-panel');assert.equal(document.querySelector('[data-offer-panel="bundles"] [aria-controls="offer-config-bundles"]').getAttribute('aria-expanded'),'true');
}));

for(const kind of ['gifts','bundles'])test(`${kind} single configured variant shows its value once and keeps multi-variant controls`,()=>harness(async({vite,render,click})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 const single={...rule('a'),allowedVariantIds:['as'],quantity:kind==='gifts'?3:1};
 await render(StorefrontWidget,{...base,[kind]:moduleFor(kind,[single,rule('b')]),offerPreview:{state:'ready',products}});
 const card=document.querySelector('[data-rule-id="a"]');assert.ok(card);assert.equal(card.querySelectorAll('select').length,0);
 assert.deepEqual([...card.querySelectorAll('[data-offer-variant-value]')].map(el=>el.textContent),['s']);
 if(kind==='bundles')await click(document.querySelector('[data-rule-id="b"][role="checkbox"]'));
 assert.ok(document.querySelector('[data-rule-id="b"] select'),'multiple configured variants retain a selector');
}));

test('variant dialog shows a sold-out badge only for confirmed sold-out stock and keeps it selectable',()=>harness(async({vite,render,click})=>{
 const {OfferVariantPicker}=await vite.ssrLoadModule('/src/prototype/OfferVariantPicker.tsx');
 const variants=Array.from({length:6},(_,i)=>({id:String(i),title:'Size '+i,options:[],price:10,available:i!==0,inventory:i===0?0:10,inventoryTracker:true,inventoryPolicy:'deny'}));
 variants[1]={...variants[1],available:false,inventory:0,inventoryTracker:false};
 await render(OfferVariantPicker,{product:{id:'p',title:'Product',variants},selected:['0'],onChange(){},locale:'en'});
 await click(document.querySelector('button'));
 const dialog=document.querySelector('[role="dialog"]');const badge=dialog.querySelector('[data-variant-sold-out]');assert.ok(badge);assert.equal(badge.textContent,'Sold out');
 assert.equal(dialog.querySelectorAll('[data-variant-sold-out]').length,1);assert.doesNotMatch(dialog.textContent,/\(Sold out\)/);
 assert.equal(badge.closest('label').querySelector('input').disabled,false);
}));

test('variant picker hides the selector when only one variant is available',()=>harness(async({vite,render})=>{
 const {OfferVariantPicker}=await vite.ssrLoadModule('/src/prototype/OfferVariantPicker.tsx');
 const variants=[
  {id:'available',title:'Available size',options:[],price:10,available:true,inventory:4,inventoryTracker:true,inventoryPolicy:'deny'},
  {id:'sold',title:'Sold size',options:[],price:10,available:false,inventory:0,inventoryTracker:true,inventoryPolicy:'deny'},
 ];
 await render(OfferVariantPicker,{product:{id:'p',title:'Product',variants},selected:['available','sold'],onChange(){},locale:'en'});
 assert.equal(document.querySelectorAll('[data-variant-list] input').length,0);
 assert.equal(document.querySelector('[data-variant-value]').textContent,'Available size');
}));

test("gift and bundle titles show Sold out only when every product variant is confirmed sold out", () =>
  harness(async ({ vite, render, click }) => {
    const { OfferModulePanel } = await vite.ssrLoadModule("/src/prototype/OfferModulePanel.tsx");
    const soldOut = { inventory: 0, inventoryTracker: true, inventoryPolicy: "deny", available: false };
    const cases = [
      ["all", [{}, {}]],
      ["partial", [{}, { inventory: 1, available: true }]],
      ["unknown", [{}, { inventoryTracker: undefined }]],
      ["oversell", [{}, { inventoryPolicy: "continue" }]],
      ["empty", []],
    ];
    const products = cases.map(([id, variants]) => ({
      id,
      title: id,
      variants: variants.map((stock, index) => ({
        id: id + (index === 0 ? "s" : "l"),
        title: "Size " + index,
        options: [],
        ...soldOut,
        ...stock,
      })),
    }));
    const fetcher = async () => json({ products, missingIds: [] });

    for (const kind of ["gifts", "bundles"]) {
      const items = cases.map(([id]) => ({ ...rule(id), allowedVariantIds: [id + "s"] }));
      await render(OfferModulePanel, {
        key: kind,
        kind,
        value: moduleFor(kind, items),
        onChange() {},
        tiers: base.tiers,
        locale: "en",
        fetcher,
        currencyCode: "USD",
        onDraftError() {},
      });
      await click(document.querySelector('[aria-controls^="offer-config-"]'));
      await settle();
      const headings = [...document.querySelectorAll('fieldset[id^="discount-source-"] > legend')];
      assert.equal(headings.length, cases.length);
      assert.deepEqual(
        headings.map(heading => heading.querySelector("[data-variant-sold-out]")?.textContent),
        ["Sold out", undefined, undefined, undefined, undefined],
      );
    }
  }));

test("product picker marks fully sold-out products in results, chips, and the selected-products dialog", () =>
  harness(async ({ vite, render, click }) => {
    const { CampaignProductPicker } = await vite.ssrLoadModule("/src/prototype/CampaignProductPicker.tsx");
    const unavailable = { inventory: 0, inventoryTracker: true, inventoryPolicy: "deny" };
    const products = Array.from({ length: 11 }, (_, index) => ({
      id: String(index),
      title: "Product " + index,
      imageUrl: null,
      variants: [
        { ...unavailable, id: index + "s" },
        { ...unavailable, id: index + "l", inventory: index === 0 ? 0 : 5 },
      ],
    }));
    const props = {
      mode: "dialog",
      locale: "en",
      onChange() {},
      fetcher: async () => json({ products, missingIds: [], nextPageInfo: null }),
    };
    const button = text => [...document.querySelectorAll("button")].find(el => el.textContent === text);
    const badges = root => [...root.querySelectorAll("[data-variant-sold-out]")];
    const chips = () => document.querySelector('[class*="scopePickerSelected"]');

    await render(CampaignProductPicker, { ...props, selectedIds: ["0", "1"] });
    await settle();
    assert.equal(badges(chips()).length, 1);
    assert.match(badges(chips())[0].closest("li").textContent, /Product 0/);
    assert.equal(chips().querySelectorAll("li").length, 2);

    await click(button("Add products"));
    const results = document.querySelector('[role="dialog"]');
    assert.equal(badges(results).length, 1);
    assert.match(badges(results)[0].closest("li").textContent, /Product 0/);
    assert.equal(badges(results)[0].closest("li").querySelector("input").disabled, false);
    await click(button("Cancel"));

    await render(CampaignProductPicker, { ...props, selectedIds: products.map(product => product.id) });
    await settle();
    await click(button("View selected items (11)"));
    const selectedDialog = document.querySelector('[role="dialog"]');
    assert.equal(badges(selectedDialog).length, 1);
    assert.match(badges(selectedDialog)[0].closest("li").textContent, /Product 0/);
    assert.ok(badges(selectedDialog)[0].closest("li").querySelector('button[aria-label="Remove Product 0"]'));
  }));

test("editor sold-out badges follow all application languages and react to language changes", () =>
  harness(async ({ vite, render }) => {
    const { ProductSoldOutBadge } = await vite.ssrLoadModule("/src/prototype/ProductSoldOutBadge.tsx");
    const product = { variants: [{ inventoryTracker: true, inventoryPolicy: "deny", inventory: 0 }] };
    const previousLanguage = i18n.language;
    try {
      await render(ProductSoldOutBadge, { product });
      const badge = document.querySelector("[data-variant-sold-out]");
      for (const [language, text] of Object.entries({
        "zh-Hans": "缺货", en: "Sold out", "zh-Hant": "缺貨", fr: "Épuisé",
        de: "Ausverkauft", es: "Agotado", it: "Esaurito", nl: "Uitverkocht",
        sv: "Slutsåld", tr: "Tükendi", "pt-BR": "Esgotado", id: "Habis",
        ms: "Kehabisan stok", th: "สินค้าหมด", vi: "Hết hàng", ja: "売り切れ",
      })) {
        await act(async () => { await i18n.changeLanguage(language); });
        assert.equal(document.querySelector("[data-variant-sold-out]"), badge, "language switches preserve the badge element");
        assert.equal(badge.textContent, text, language);
      }
    } finally {
      await act(async () => { await i18n.changeLanguage(previousLanguage); });
    }
  }));

test('offer layout choices remove borderless lists and add a tier gift layout only for gifts', () => harness(async ({vite,render,click}) => {
  const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');
  let current=defaultOfferModule('gifts').style.desktop;
  await render(OfferStyleEditor,{kind:'gifts',locale:'en',value:current,onChange(value){current=value;}});
  assert.equal(document.querySelector('input[value="list"]'),null);
  const tiered=document.querySelector('input[value="tiered"]');assert.ok(tiered);
  assert.ok(tiered.closest('label').querySelector('svg[viewBox="0 0 70 28"]'));
  await click(tiered);assert.equal(current.layout.cardLayout,'tiered');assert.equal(current.layout.columns,1);assert.equal(current.layout.mode,'grid');
  await render(OfferStyleEditor,{kind:'bundles',locale:'en',value:defaultOfferModule('bundles').style.desktop,onChange(){}});
  assert.equal(document.querySelector('input[value="list"]'),null);assert.equal(document.querySelector('input[value="tiered"]'),null);
  assert.equal(document.querySelectorAll('input[type="radio"]').length,3);
}));

test('tier gift preview evaluates each tier and includes only the selected tier gifts once', () => harness(async ({vite,render,click,change}) => {
  const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
  const gifts=moduleFor('gifts',[rule('a',2),rule('b',3)]);gifts.style.desktop.layout.cardLayout='tiered';
  const props={...base,gifts,offerPreview:{state:'ready',products}};await render(StorefrontWidget,props);
  const tiers=()=>[...document.querySelectorAll('[data-tier-gifts]')];assert.equal(tiers().length,2);
  const card=(tier,id)=>tiers().find(el=>el.dataset.tierGifts===String(tier)).querySelector(`[data-rule-id="${id}"]`);
  assert.equal(card(2,'a').dataset.locked,'false');assert.ok(!card(2,'b'),'b does not apply to tier 2');assert.equal(card(4,'b').dataset.locked,'false');
  assert.equal(document.querySelectorAll('[data-offer-receipt-kind="gifts"]').length,2);
  await click(document.querySelector('button[aria-pressed="false"][class*="tierOption"]'));
  assert.equal(document.querySelectorAll('[data-offer-receipt-kind="gifts"]').length,1);
  await click(card(4,'b').querySelector('[data-offer-lock]'));
  assert.equal(document.querySelectorAll('[data-offer-receipt-kind="gifts"]').length,2);
  await change(card(2,'a').querySelector('select'),'al');
  assert.equal(document.querySelectorAll('[data-offer-receipt-kind="gifts"]').length,1);
  assert.equal(card(2,'a').querySelector('select').value,'al');assert.equal(card(4,'a').querySelector('select').value,'al');
  await render(StorefrontWidget,{...props,device:'mobile'});assert.equal(tiers().length,0);assert.equal(document.querySelectorAll('[data-offer-kind="gifts"]').length,1);
}));

test('tier gift blocks are absent when that tier has no eligible gifts and the layout icon is monochrome', () => harness(async ({vite,render})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 const gifts=moduleFor('gifts',[rule('a',3)]);gifts.style.desktop.layout.cardLayout='tiered';
 await render(StorefrontWidget,{...base,gifts,offerPreview:{state:'ready',products}});
 assert.ok(!document.querySelector('[data-tier-gifts="2"]'),'tier without eligible gifts has no section');
 assert.ok(document.querySelector('[data-tier-gifts="4"]'));
 const unavailable={...products[0],variants:products[0].variants.map(v=>({...v,availability:'sold_out',available:false}))};
 await render(StorefrontWidget,{...base,gifts,offerPreview:{state:'ready',products:[unavailable]}});
 assert.ok(!document.querySelector('[data-tier-gifts]'),'all filtered gifts leave no section');
 const {OfferStyleEditor}=await vite.ssrLoadModule('/src/prototype/OfferStyleEditor.tsx');
 await render(OfferStyleEditor,{kind:'gifts',locale:'en',value:gifts.style.desktop,onChange(){}});
 const icon=document.querySelector('input[value="tiered"]').closest('label').querySelector('svg');
 for(const node of icon.querySelectorAll('[fill], [stroke]'))for(const attribute of ['fill','stroke']){
  const color=node.getAttribute(attribute);if(!color?.startsWith('#'))continue;
  assert.match(color,/^#[\da-f]{6}$/i);assert.equal(color.slice(1,3),color.slice(3,5));assert.equal(color.slice(3,5),color.slice(5,7));
 }
}));

test('tier gifts filter each rule by its allowed tiers and lock against the actual selected tier',()=>harness(async({vite,render,click})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 const tiers=[1,2,4].map(q=>({tierId:'t'+q,quantity:q,label:'Tier '+q,discountPercent:0,recommended:q===1}));
 const gift=(id,ids)=>({...rule(id),trigger:{type:'tiers',tierIds:ids}});
 const gifts=moduleFor('gifts',[gift('a',['t2','t4']),gift('b',['t1']),gift('c',['t1','t4'])]);gifts.style.desktop.layout.cardLayout='tiered';
 await render(StorefrontWidget,{...base,tiers,gifts,offerPreview:{state:'ready',products}});
 const card=(q,id)=>document.querySelector(`[data-tier-gifts="${q}"] [data-rule-id="${id}"]`);
 assert.ok(!card(1,'a'),'a never appears in a non-applicable tier even alongside other gifts');
 assert.ok(!card(2,'b'));assert.ok(!card(4,'b'));assert.ok(!card(2,'c'),'custom tier gaps stay hidden');
 assert.equal(card(2,'a')?.dataset.locked,'true');assert.equal(card(4,'a')?.dataset.locked,'true');
 await click(card(4,'a').querySelector('[data-offer-lock]'));
 assert.equal(document.querySelector('[data-tier-selected="true"] [data-tier-gifts]').dataset.tierGifts,'4');
 assert.equal(card(2,'a').dataset.locked,'false');assert.equal(card(4,'a').dataset.locked,'false');
 assert.equal(document.querySelectorAll('[data-offer-receipt-kind="gifts"]').length,2);
 assert.equal(card(1,'b').dataset.locked,'true','only-tier gift locks when selected tier is outside its scope');
 await click(card(1,'b').querySelector('[data-offer-lock]'));
 assert.equal(document.querySelector('[data-tier-selected="true"] [data-tier-gifts]').dataset.tierGifts,'1');
}));

test('tier gift information uses shared state colors and never renders gift price pairs',()=>harness(async({vite,render})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 const gifts=moduleFor('gifts',[rule('a',2),rule('b',3)]);gifts.style.desktop.layout.cardLayout='tiered';gifts.style.mobile.layout.cardLayout='tiered';
 gifts.display={...gifts.display,showLockedProductInfo:true};
 gifts.style.desktop.colors={eligibleBackground:'#d7f4d2',lockedBackground:'#ffc9cf'};
 gifts.style.mobile.colors={eligibleBackground:'#c7e7ff',lockedBackground:'#ffe6b3'};
 const tiers=base.tiers.map(t=>({...t,recommended:t.quantity===2}));
 for(const device of ['desktop','mobile']){
  await render(StorefrontWidget,{...base,tiers,device,gifts,offerPreview:{state:'ready',products}});
  assert.ok(!document.querySelector('[data-tier-gifts] [data-tier-gift-prices]'),'tier gifts omit sale and original prices');
  const group=document.querySelector('[data-tier-gifts="4"]');assert.equal(group.dataset.showLockedInfo,'true');
  assert.equal(group.style.getPropertyValue('--offer-eligible-background'),gifts.style[device].colors.eligibleBackground);
  assert.equal(group.style.getPropertyValue('--offer-locked-background'),gifts.style[device].colors.lockedBackground);
  assert.equal(group.style.getPropertyValue('--offer-lock-filter'),'none');
  assert.equal(document.querySelectorAll('[data-offer-receipt-kind="gifts"]').length,1);
 }
}));

test('tier gift layout fixes labels below titles and exposes the shared blur control',()=>harness(async({vite,render,click,change})=>{
 const {OfferModulePanel}=await vite.ssrLoadModule('/src/prototype/OfferModulePanel.tsx');
 const {offerRefinementText}=await vite.ssrLoadModule('/src/prototype/offer-ui-copy.ts');
 let current=moduleFor('gifts',[rule('a')]);
 function Form(){const [value,setValue]=React.useState(current);current=value;return React.createElement(OfferModulePanel,{kind:'gifts',value,onChange:setValue,tiers:base.tiers,locale:'en',fetcher:async()=>json({products:pickerProducts(),missingIds:[]}),currencyCode:'USD',onDraftError(){}});}
 await render(Form,{});await click(document.querySelector('[aria-expanded]'));await settle();
 await click(document.getElementById('offer-gifts-style-tab'));await click(document.querySelector('input[value="tiered"]'));
 assert.equal(current.display.labelPosition,'below_title');
 assert.equal(document.querySelector('[data-offer-carousel]'),null);await click(document.getElementById('offer-gifts-settings-tab'));
 const blur=document.querySelector('[data-offer-lock-blur]');assert.ok(blur,'settings expose the blur control while info is hidden');
 await change(blur,'9');assert.equal(current.style.desktop.lock.blurPx,9);
 await click(document.querySelector('[data-offer-show-locked-info]'));assert.equal(document.querySelector('[data-offer-lock-blur]'),null);
 await click(document.getElementById('offer-gifts-style-tab'));assert.ok(!document.querySelector('[data-offer-lock-blur]'));
 await click(document.getElementById('offer-gifts-settings-tab'));assert.equal(document.querySelectorAll('input[name="gifts-badge-position"]').length,0);
 assert.equal(offerRefinementText('zh-Hans','belowTitle'),'商品标题下面');
}));

test('tier gift badges render below product titles even for a historical corner setting',()=>harness(async({vite,render})=>{
 const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
 const gifts=moduleFor('gifts',[{...rule('a'),label:'Gift badge',labelPosition:'corner'}]);gifts.display={...gifts.display,labelPosition:'corner'};gifts.style.desktop.layout.cardLayout='tiered';
 await render(StorefrontWidget,{...base,gifts,offerPreview:{state:'ready',products}});
 const card=document.querySelector('[data-tier-gifts] [data-rule-id="a"]'),title=card.querySelector('strong');
 assert.equal(title.nextElementSibling?.textContent,'Gift badge');assert.equal(title.nextElementSibling?.parentElement,title.parentElement);
}));

for (const kind of ['gifts', 'bundles']) test(`${kind} shows a sole in-stock specification once and retains unknown-stock options`, () => harness(async ({vite,render,click,change}) => {
  const {StorefrontWidget}=await vite.ssrLoadModule('/src/prototype/StorefrontWidget.tsx');
  const product=structuredClone(products[0]);
  const [small,large]=product.variants;
  Object.assign(small,{available:false});
  Object.assign(large,{title:'Default Title',options:[{value:'Blue'},{value:'L'}]});
  const show=()=>render(StorefrontWidget,{...base,[kind]:moduleFor(kind,[rule('a')]),offerPreview:{state:'ready',products:[structuredClone(product)]}});
  await show();
  const card=()=>document.querySelector('[data-rule-id="a"]');
  if(kind==='bundles') await click(card());
  assert.equal(card().querySelectorAll('select').length,0);
  assert.equal(card().querySelector('[data-offer-variant-value]').textContent,'Blue / L');
  Object.assign(small,{available:false,availability:'unknown',title:'Default Title',options:[{value:'Red'},{value:'S'}]});
  await show();
  assert.deepEqual([...card().querySelectorAll('select option')].map(node=>node.textContent),['Red / S','Blue / L']);
  await change(card().querySelector('select'),small.id);
  assert.equal(card().dataset.included,'false');
  assert.ok(!document.querySelector('[data-offer-receipt]'));
}));

test('merchant picker uses actual specifications for duplicate Default Title variants',()=>harness(async({vite,render})=>{
  const {OfferVariantPicker}=await vite.ssrLoadModule('/src/prototype/OfferVariantPicker.tsx');
  const variants=['Blue','Red'].map(id=>({id,title:'Default Title',options:[{value:id}],available:true}));
  await render(OfferVariantPicker,{product:{id:'p',title:'Product',variants},selected:['Blue'],onChange(){},locale:'en'});
  assert.deepEqual([...document.querySelectorAll('[data-variant-list] label')].map(node=>node.textContent),['Blue','Red']);
  const many=[variants[0],...Array.from({length:5},(_,index)=>({...variants[1],id:'out'+index,available:false}))];
  await render(OfferVariantPicker,{product:{id:'p',title:'Product',variants:many},selected:['Blue'],onChange(){},locale:'en'});
  assert.equal(document.querySelector('[data-variant-value]').textContent,'Blue');
  assert.ok(!document.querySelector('fieldset button'));
}));

test('merchant can repair a rule when its only selected variant is now sold out', () => harness(async ({ vite, render, click }) => {
  const { OfferVariantPicker } = await vite.ssrLoadModule('/src/prototype/OfferVariantPicker.tsx');
  const variants = [{ id:'a', title:'Red', available:false }, { id:'b', title:'Blue', available:true }];
  let next;
  await render(OfferVariantPicker, { product:{id:'p', title:'Product', variants}, selected:['a'], onChange:value => { next = value; }, locale:'en' });
  const choices = document.querySelectorAll('[data-variant-list] input');
  assert.equal(choices.length, 2);
  await click(choices[1]);
  assert.deepEqual(next, ['a', 'b']);
}));

test('translation preview shares the picker page and keeps the main product out of both modules', () =>
  harness(async ({vite,render}) => {
    const { Translations } = await vite.ssrLoadModule('/src/prototype/Translations.tsx');
    let reads = 0;
    const fetcher = async url => {
      if (url.includes('store-languages')) return json({languages:['en'], defaultLanguage:'en'});
      if (url.includes('/translations/')) return json({translations:{}});
      if (url.endsWith('/markets')) return json({markets:[], shopCurrencyCode:'USD'});
      if (url.includes('/products?')) {
        reads++;
        return json({products:Array.from({length:6},(_,i)=>({
          id:'p'+i, title:'Product '+i, variants:[{id:'v'+i, available:true, price:20, options:[]}],
        })), nextPageInfo:null, missingIds:[]});
      }
      return json({});
    };
    await render(Translations,{shopId:'sample-page',fetcher,notify:()=>{}});
    await settle();
    await settle();
    assert.equal(reads,1);
    const cards = [...document.querySelectorAll('[data-rule-id]')];
    assert.equal(cards.length,4);
    assert.ok(cards.every(card=>!card.dataset.ruleId.endsWith('-p0')));
  }));

test('preloaded exclusion selections respect the catalog limit without opening the search', () => harness(async ({ vite, render }) => {
  const { CampaignProductPicker } = await vite.ssrLoadModule('/src/prototype/CampaignProductPicker.tsx');
  const selectedIds = Array.from({ length: 501 }, (_, i) => String(i + 1000));
  const batches = [];
  await render(CampaignProductPicker, { mode: 'dialog', lazy: true, preloadSelection: true, selectedIds, onChange() {}, locale: 'en',
    fetcher: async url => {
      const ids = new URL(url, 'https://example.test').searchParams.get('ids').split(',');
      batches.push(ids);
      return json({ products: ids.map(id => ({ id, title: id })), missingIds: [] });
    } });
  await settle();
  assert.deepEqual(batches.map(ids => ids.length), [500, 1]);
  assert.deepEqual(batches.flat(), selectedIds);
}));

test('missing saved SKU is removable without changing the valid or sold-out selections',()=>harness(async({vite,render,click})=>{
  const {OfferVariantPicker}=await vite.ssrLoadModule('/src/prototype/OfferVariantPicker.tsx');
  const variants=[{id:'available',title:'Size S',available:true},{id:'sold',title:'Size M',available:false}];
  let saved;
  await render(OfferVariantPicker,{product:{id:'p',title:'Product',variants},selected:['available','deleted','sold'],onChange:ids=>{saved=ids},locale:'zh-Hans'});
  const alert=document.querySelector('[role="alert"]');
  assert.match(alert.textContent,/deleted/);
  assert.equal(saved,undefined);
  await click(alert.querySelector('button'));
  assert.deepEqual(saved,['available','sold']);
}));
