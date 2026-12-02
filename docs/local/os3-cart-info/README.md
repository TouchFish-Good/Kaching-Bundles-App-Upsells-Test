# OS3 product information badge placement

Run `node docs/local/os3-cart-info/review-server.mjs`, visit http://127.0.0.1:5204/cart . Local simulation only, not the SHOPLINE editor or a deployed storefront.

The actual runtime and OS3 embed template are used. Simulated controls expose 商品图左上、商品图左下、商品图右上、商品图右下、商品信息中. reference-image.png preserves the existing default image corner behavior; product-info.png shows gift/bundle/multi labels under .cart-item__product-infos-text. Browser checks confirmed each badge is the last child with computed position:static, redraw preserves placement and switching back restores image corner coordinates0. Ordinary rows remain unbadged. OS2.1 settings are not changed.

Platform theme editor save/published storefront behavior remains unverified. No live store writes or activity changes were performed.
