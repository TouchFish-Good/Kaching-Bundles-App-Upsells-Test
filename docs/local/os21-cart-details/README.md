# OS2.1 badge placement in cart details

Run `node docs/local/os21-cart-details/review-server.mjs`, then visit http://127.0.0.1:5203/?role=bundle . This local simulation uses the user-provided OS2.1 cart row fixture and actual runtime/configuration templates. It does not change the real store.

Screenshots: reference-before.png uses the HEAD runtime with the old image placement. bundle.png, gift.png and multi.png show labels as the last child of .cart-item__details. Browser computed style confirmed position:static, no image badge and lastElementChild equality. after-delete.png verifies the existing local section refresh flow remains functional. Gift plus stays disabled.

All OS2.1 gift/bundle/multi position controls and data-position bindings have been removed; other settings are preserved. OS3 image placement and corner controls remain intact. Real platform publication/editor state and storefront end-to-end checks remain pending.
