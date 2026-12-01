# Cart association removal implementation plan

**Goal:** After the last main line of a composite add is removed, remove its gift/bundle lines without touching independently purchased variants.
**Architecture:** An idempotent global embed script reads complete cart snapshots, groups strict gift-bundles-v1 properties by campaign/source/context, and removes only orphan accessories via documented POST /cart/update with id, groupId and quantity:0. Run on page entry, fetch/XHR cart writes and theme cart refresh events. Serialize cleanup, defer while cart writes run, re-read before each delete, and verify results. Script also loads from product blocks. Global embed must be enabled by merchant; discount function remains the eligibility backstop.
**Tech stack:** Plain browser JavaScript, existing OS3/OS2.1 extension resources, Node test/linkedom/vm.
**Spec:** User-approved rules in current chat (2026-12-01): only remove accessories after all same-combination main rows disappear; preserve other contexts and ordinary purchases; support page and drawer.

## Constraints and review focus
- Work only in test repository; no push/publication without batch approval.
- No focus CSS changes or new API capabilities.
- Documented update API uses variant id plus groupId; duplicate/ambiguous identities must never be deleted.
- Handle invalid/missing properties, incomplete cart reads, failed/uncertain writes, repeat script loads, concurrent adds/updates, partial main removal, duplicate variants in independent groups, and storefront pages with no product block.
- No guarantee against JavaScript bypass; existing server function eligibility remains required.

## Tasks
- [x] Write failing planner tests for group isolation, last-main removal, malformed data and update identity collisions.
- [x] Implement pure planner and snapshot-based serialized cleanup with recheck and uncertainty handling.
- [x] Test fetch/XHR/event triggers, repeated bootstrap, no block cart page, errors, in-flight adds and fresh UI notification.
- [x] Wire invisible global app embed and product loaders; synchronize compatibility resources and verify schema against documentation.
- [x] Run targeted and theme regression checks, local browser page/drawer fixture QA with screenshots; update APP_PROGRESS and review all changed/untracked files.
- [ ] Present concrete local result and ask approval before push/deploy; theme extension publication stays with user.

## Implementation rulings
- Keep existing demo embed untouched; add a separate invisible Cart offer linking embed. Both product block fallbacks load the same singleton runtime.
- Refresh already-open OS3 drawers using documented cart:open refresh:true; use page reload as OS2.1/cart-page fallback. A cancelable quantity-breaks:cart-cleaned event permits custom theme rendering without reload.
- Snapshot rows with ambiguous SKU/groupId or malformed association metadata are not deleted. Unknown numeric IDs invalidate the snapshot to prevent string/number collision bypasses.
- Frontend linking is not an atomic platform transaction or checkout guarantee; retain server-side eligibility validation. Multi-tab simultaneous cart edits remain a platform race boundary.
