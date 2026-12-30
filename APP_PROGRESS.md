# App progress

## Engagement blocks

- Countdown and scratch-card controls are available per tier in the editor.
- Desktop and mobile engagement styles use the shared device toggle.
- Preview and OS 2.1 / OS 3.0 app-block render localized countdown and scratch-card copy.
- Consecutive scratch-card tiers are revealed as one group, with keyboard activation support.
- Countdown expiry filters the affected tier and hides the widget when no tiers remain.

## Verification

- `npm run theme:check`
- `npm run test:theme` (362 tests passed)
- `web/test/translation-key-contract.test.mjs` (all tests passed)
- `web/test/engagement-config.test.mjs` (all tests passed)
- Web and Worker TypeScript checks passed.

This work is limited to the test repository. Production has not been changed or deployed.
