# App progress

## Engagement blocks

- Countdown and scratch-card controls are independent editor panels after the gift and bundle panels.
- Countdown uses the same `DateTimeInput` and `SelectionDialog` as campaign start and end times.
- Desktop and mobile engagement styles use the same device toggle and two-column style field grid as gift and bundle styles.
- Preview and OS 2.1 / OS 3.0 app-block render localized countdown and scratch-card copy below the region heading.
- A countdown expiry hides the complete preview or app-block, rather than leaving partially active tiers visible.
- Consecutive scratch-card tiers are revealed as one group, with keyboard activation and pointer drag scratching.
- Scratch reveal uses a project-owned canvas treatment and confetti animation. It does not copy third-party SVG artwork.
- Adding, copying, deleting and selecting tiers keeps countdown and scratch-card configuration scoped to the intended tier IDs.
- Countdown and scratch-card panels now use the same collapsible header, device-toggle placement and enable switch layout as gifts and bundles.
- The test storefront campaign currently used for verification has an expired countdown end time (`2026-12-30T08:18:00.000Z`). The storefront contract intentionally hides the entire app-block after that time.

## Verification

- `npm run theme:check`
- `npm run test:theme` (362 tests passed)
- `cd web && npx tsc --noEmit`
- `web/test/translation-key-contract.test.mjs` (all tests passed)
- `web/test/engagement-config.test.mjs` (all tests passed)
- `cd web && node --test test/engagement-config.test.mjs test/translation-key-contract.test.mjs test/date-time-input.test.mjs` (14 tests passed; existing jsdom canvas warning remains)

This work is limited to the test repository. Production has not been changed or deployed.

## Current engagement polish

- Disabled countdown and scratch-card panels keep their end-time, trigger and style controls editable.
- Scratch-card typography is labeled `Typography`, countdown typography is split into title and time controls, and the panel descriptions are removed.
- Preview and OS 2.1 / OS 3.0 scratch surfaces use a DPR-aware canvas, soft destination-out brush, 60% sampled reveal threshold, pointer and touch input, keyboard reveal, fallback reveal when Canvas is unavailable, and an animated brand-colored brush guide.
- Scratch overlays use the configured background and text colors, keep one centered visible sentence, fade the mask before confetti, and size themselves from the attached tier content.

## Latest verification

- `npm run theme:sync` and `npm run theme:check` passed.
- `cd web && npx tsc --noEmit` passed.
- `cd web && npm run build` passed.
- `npm run test:theme` passed. The combined editor test command completed its assertions with existing React SSR `useLayoutEffect` warnings. The root `npm run build` remains blocked by an existing `.superpowers` workspace import of a missing `theme-app-extension/i18n/cs.json`, while the real `web` build passes.

## Editor stability follow-up

- Engagement panels now mirror gift and bundle panels with Settings / Style tabs. The PC / Mobile device toggle remains beside the enable switch whenever a panel is expanded.
- Expired countdowns hide the live storefront widget only. Editor and translation previews remain visible for expired campaigns so opening a detail page does not blank the preview.
- Countdown style reads tolerate legacy records without a mobile/desktop style object and fall back to safe defaults instead of throwing during render.

## Scratch interaction refinement

- All device toggles use the fixed `PC` / `Mobile` labels.
- Engagement radius uses the same range-slider treatment as gift and bundle styles and is placed before the shared color picker.
- Scratch masks now contain the actual tier title, subtitle, tag and computed amount instead of placeholder tier copies. Re-enabling or remounting a scratch group resets its revealed state.
- The guide stroke is progressively drawn from start to finish with an animated brush tip, leaving unwritten portions transparent.

## Scratch continuity and layout follow-up

- Pointer and touch scratches interpolate between sampled points so fast movement does not leave gaps in the erased mask.
- Confetti rise is controlled by `--scratch-confetti-height` in preview and `--qb-scratch-confetti-height` in app-block, with a 140px default.
- Tier and composer containers now enforce full-width, zero-minimum-width sizing across stacked, grid and horizontal layouts.
- Scratch content continues to use the actual tier title, subtitle, tag and computed amount as the masked content. No generated placeholder tier data is used.
