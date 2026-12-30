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
