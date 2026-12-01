# Gift badge embed settings

Added show/hide, four corner positions, CSS background gradient, shared text/icon color, and separate font/icon sizes to both App Embed templates.

Default background is directly stored and referenced as `linear-gradient(134deg, #E91E63 0%, #FF6584 100%)`. Text/icon default is white. Empty background renders transparent. Hiding badges retains gift quantity protection.

## Verification

- Cart association/refresh tests: 69/69 passed.
- Theme check and official SLine syntax validation passed.
- Full theme suite: 216/217 passed; existing default widget radius mismatch (10px vs 8px) remains.
- Local Chrome: computed gradient and white text/SVG confirmed; bottom-right, alternate gradient, hide/re-enable verified.
- Screenshots: `reference-before.png` from previous committed runtime; `default-desktop.png` from current implementation.
- This harness uses simulated cart/config controls. Actual SHOPLINE editor controls, saving and published-store behavior remain unverified.

2026-12-01 follow-up: OS3 default gradient changed to `linear-gradient(134deg, #E91E63 0%, #FF6584 100%)`. OS2.1 compatibility schema uses `color` with default `#E91E63` because current official search did not establish color_background support for 2.1. Actual 2.1 editor verification pending. Earlier screenshot predates this default change.
