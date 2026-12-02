# OS2.1 cart compatibility verification

Run `node docs/local/os21-cart-compatibility/review-server.mjs`, open http://127.0.0.1:5202/?role=bundle . This local harness uses the exact user-provided cart row HTML, actual updated runtime and compatibility embed configuration; only its cart/API responses and section component descriptor are simulated.

Screenshots: reference-before.png shows the deployed runtime missing the label on .cart-item__media. bundle.png, gift.png and multi.png show all supported roles after adaptation. after-delete.png shows the association removed, bubble count0 and preserved drawer shell after section rendering, without navigation. Gift quantity increase remains disabled; bundle/multi controls remain usable.

Sparrow read-only verification of the real connected store confirmed themeTypeVersion2.1, .cart-drawer__body and native getSectionsToRender descriptors for cart-drawer/cart-icon-bubble/cart-icon-bubble-mobile. A real GET section request returned HTTP200 and every expected selector. It also exposed empty embed color values from .hex reads, so the compatibility template now supports string and hex-object forms with preset fallbacks.

No live cart write/delete was performed. The modified extension has not yet been published or validated in the real store; final end-to-end deletion and color-setting persistence must be checked after publication. Browser checks here are local simulation, not evidence of a deployed fix.
