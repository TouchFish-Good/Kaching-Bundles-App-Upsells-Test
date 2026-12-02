# Local cart badge verification

Run `node docs/local/cart-badge-types/review-server.mjs` and visit http://127.0.0.1:5200/cart . This simulated fixture sends no shop requests and does not represent the actual SHOPLINE editor.

- default-desktop.png: OS3 gradients and final short Chinese labels.
- mobile.png: 390px OS2.1 solid colors, final traditional Chinese labels.
- reference-before.png: HEAD runtime, gift badge only.
- adjusted-desktop.png: independent settings/redraw before wording adjustment.
- compatibility-desktop.png: diagnostic capture before color extraction fix; final corrected appearance is mobile.png.

Actual platform editor configuration, saved settings and live cart metadata persistence remain unverified.
