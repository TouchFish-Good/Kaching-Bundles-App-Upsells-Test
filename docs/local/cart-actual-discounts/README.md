# Actual-discount cart badge local verification

Run `node docs/local/cart-actual-discounts/review-server.mjs`, then visit http://127.0.0.1:5201/ . This fixture simulates observed cart allocation shape and uses the actual updated runtime. It does not call or alter the real store.

Screenshots: reference-before.png (old runtime, only component main labeled), discounted.png (both ordinary and component adds labeled), no-discount.png (both labels removed). The browser also checked an unrelated promotion ID: no multi badge.

Sparrow read-only store inspection confirmed activity_seq/promotion_seq are decimal strings and match the test publication ID. No raw cart, credentials or cookies are saved here. Hidden source attributes are tested through actual component add payloads; live platform persistence still needs post-publication verification.
