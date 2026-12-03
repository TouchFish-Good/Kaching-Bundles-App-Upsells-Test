# Current-product accessory filtering — local evidence

This is a synthetic browser fixture, not a SHOPLINE-rendered page or live checkout verification. It serves the actual app-block JS/CSS, native catalog markup and synthetic campaign response. Product A is configured as both gift and bundle. Both matching accessory cards disappear on A's page, A retains the10% main tier, gift B is included, and bundle D can be checked normally. At4 main units the selected fixture totals46 USD (36 main +0 gift +10 bundle), with80 original and34 savings.

- reference-os21.png: previous runtime at5a6adcc, self product cards remain and main quote is full price.
- result-os21.png and result-os3.png: current runtime, retained main discount and other accessories after bundle selection.
- review-server.mjs: reproducible local fixture at127.0.0.1:5210. OS2.1 USD prices are currency subunits, OS3 USD fixture prices are hundredths. No real cart writes or orders occur.

## Validation

Actual SQLite-backed Worker/D1 repositories, public route and generated JSON → Go codec tests10/10 pass, including OS2.1 identity, explicit exclusions and rollout gate. React editor tests47/47 pass. Theme249 tests:248 pass, existing10px-versus8px default radius test fails. Go V2/accessory and codec tests pass. Full Go suite has the existing TestOverlappingDiscountNodesExcludeOnlyConflictedProduct failure; reproduced with baseline HEAD accessory.go in a separate temporary copy. Worker typecheck, frontend build and theme sync/syntax/diff checks pass. Cloudflare pool cannot start because of existing node:vm runtime import failure. Official Function CLI scan passes, but WASM construction stops because TinyGo0.27.0 is absent. Existing dist/function.wasm is not updated or claimed verified.

## Rollout requirements

SHOPLINE_MAIN_LINE_ELIGIBILITY_ENABLED defaults off, retaining legacy public accessory exclusion. Publishing the Worker alone does not enable A as a main product. Publish the new Function and theme extension, deploy Worker with gate off, rebuild every active campaign's platform discount rule and native catalog index, verify no generated accessory exclusions remain (merchant explicit exclusions stay), then explicitly enable the gate. Do not enable with old Function/rule snapshots; no live configuration was modified here. Actual storefront/cart/checkout verification remains pending.
