package discount

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"

	"github.com/mailru/easyjson"
	"github.com/shoplinedev/function-extensions-template/templates/product-discount-customizations/module"
)

// Every fixture crosses the generated request parser and response serializer,
// including metafield JSON and actual SHOPLINE property arrays.
func v2Rule(gifts, bundles string) string {
	r := strings.Replace(testRule(`[{"tierId":"two","quantity":2,"discountType":"none"},{"tierId":"three","quantity":3,"discountType":"none"}]`), `"schemaVersion":1`, `"schemaVersion":2`, 1)
	r = strings.Replace(r, `"productIds":["p1"]`, `"productIds":["p1","p2"]`, 1)
	if gifts != "" {
		r = strings.TrimSuffix(r, "}") + `,"gifts":` + gifts + `}`
	}
	if bundles != "" {
		r = strings.TrimSuffix(r, "}") + `,"bundles":` + bundles + `}`
	}
	return r
}
func offerItem(id, product string, trigger int, quantity int, typ string, value int) string {
	return fmt.Sprintf(`{"ruleId":%q,"displayOrder":%d,"productId":%q,"allowedVariantIds":[%q],"quantity":%d,"discountType":%q,"discountValue":%d,"trigger":{"type":"quantity","operator":"gte","quantity":%d}}`, id, trigger, product, "v-"+product, quantity, typ, value, trigger)
}
func testOfferModule(mode string, items ...string) string {
	return `{"version":1,"enabled":true,"selectionMode":"` + mode + `","quantityMode":"fixed","quotaScope":"main_product","items":[` + strings.Join(items, ",") + `]}`
}
func accessory(id, product, role, rule, source string, q int64) *module.CartLineInput {
	l := testLine(id, product, "10.00", "9.00", q)
	l.Merchandise.ProductVariant.Sku = pointer("v-" + product)
	values := map[string]string{"_qb_protocol": "gift-bundles-v1", "_qb_campaign": "offer-1", "_qb_role": role, "_qb_rule": rule, "_qb_source_product": source, "_qb_context": "ctx-" + id}
	for name, value := range values {
		l.Properties = append(l.Properties, &module.CartLineProperties{Name: pointer(name), Value: pointer(value), Type: pointer("text"), Show: pointer(false), RoleVisibility: pointer("none")})
	}
	return l
}
func setProperty(l *module.CartLineInput, name, value string) {
	for _, p := range l.Properties {
		if *p.Name == name {
			*p.Value = value
			return
		}
	}
}

type v2Target struct {
	Quantity int64
	Amount   string
	Mode     string
	Each     bool
}

func serializedTargets(t *testing.T, rules []string, lines ...*module.CartLineInput) map[string]v2Target {
	t.Helper()
	encoded, err := json.Marshal(testRequestWithRules(rules, lines...))
	if err != nil {
		t.Fatal(err)
	}
	var req module.ProductDiscountCustomizationFunctionRequest
	if err = easyjson.Unmarshal(encoded, &req); err != nil {
		t.Fatal(err)
	}
	out := EvaluateDiscounts(&req)
	encoded, err = easyjson.Marshal(out)
	if err != nil {
		t.Fatal(err)
	}
	var decoded module.ProductDiscountCustomizationFunctionResponse
	if err = json.Unmarshal(encoded, &decoded); err != nil {
		t.Fatal(err)
	}
	got := map[string]v2Target{}
	for _, d := range decoded.Discounts {
		for _, target := range d.Targets {
			if target.CartLine == nil || target.CartLine.Id == nil || target.CartLine.Quantity == nil {
				t.Fatalf("invalid target %s", encoded)
			}
			id := *target.CartLine.Id
			if _, exists := got[id]; exists {
				t.Fatalf("double-discounted line %s: %s", id, encoded)
			}
			value := target.Value
			if value == nil {
				value = d.Value
			}
			if value == nil {
				t.Fatalf("missing amount: %s", encoded)
			}
			item := v2Target{Quantity: *target.CartLine.Quantity, Mode: "shop"}
			if value.FixedAmount != nil {
				item.Amount = *value.FixedAmount.Amount
				item.Each = *value.FixedAmount.AppliesToEachItem
			} else if value.PresentmentFixedAmount != nil {
				item.Mode = "presentment"
				item.Amount = *value.PresentmentFixedAmount.Amount
				item.Each = *value.PresentmentFixedAmount.AppliesToEachItem
			} else {
				t.Fatalf("unexpected value %s", encoded)
			}
			got[id] = item
		}
	}
	return got
}
func assertTargets(t *testing.T, got, want map[string]v2Target) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("targets got %#v; want %#v", got, want)
	}
}
func TestV2GiftTriggersAccumulateAndVariantsCountOnce(t *testing.T) {
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0), offerItem("b", "gb", 3, 1, "fixed_price", 0)), "")
	for _, tc := range []struct {
		quantity int64
		want     map[string]v2Target
	}{{2, map[string]v2Target{"ga": {1, "10.00", "shop", false}}}, {4, map[string]v2Target{"ga": {1, "10.00", "shop", false}, "gb": {1, "10.00", "shop", false}}}} {
		t.Run(fmt.Sprint(tc.quantity), func(t *testing.T) {
			assertTargets(t, serializedTargets(t, []string{r}, testLine("main1", "p1", "20.00", "18.00", 1), testLine("main2", "p1", "20.00", "18.00", tc.quantity-1), accessory("ga", "ga", "gift", "a", "p1", 2), accessory("gb", "gb", "gift", "b", "p1", 2)), tc.want)
		})
	}
}
func TestV2CapsPoolEligibleProductsAndIgnoreContexts(t *testing.T) {
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 2, "fixed_price", 0)), "")
	for _, q := range []int64{1, 2, 3} {
		t.Run(fmt.Sprint(q), func(t *testing.T) {
			wantQ := q
			if q == 3 {
				wantQ = 2
			}
			amount := []string{"", "10.00", "20.00"}[wantQ]
			assertTargets(t, serializedTargets(t, []string{r}, testLine("m1", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", q)), map[string]v2Target{"g": {wantQ, amount, "shop", false}})
		})
	}
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m1", "p1", "20.00", "18.00", 2), testLine("m2", "p2", "20.00", "18.00", 2), accessory("a", "ga", "gift", "a", "p1", 1), accessory("b", "ga", "gift", "a", "p1", 3), accessory("c", "ga", "gift", "a", "p2", 3)), map[string]v2Target{"a": {1, "10.00", "shop", false}, "b": {3, "30.00", "shop", false}})
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m1", "p1", "20.00", "18.00", 1), testLine("m2", "p2", "20.00", "18.00", 1), accessory("g", "ga", "gift", "a", "p1", 2)), map[string]v2Target{})
}
func TestV2RejectsForgedAccessoryIdentity(t *testing.T) {
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), "")
	tests := map[string]func(*module.CartLineInput){
		"cross campaign":  func(l *module.CartLineInput) { setProperty(l, "_qb_campaign", "other") },
		"wrong protocol":  func(l *module.CartLineInput) { setProperty(l, "_qb_protocol", "wrong") },
		"main role":       func(l *module.CartLineInput) { setProperty(l, "_qb_role", "main") },
		"wrong role":      func(l *module.CartLineInput) { setProperty(l, "_qb_role", "bundle") },
		"malformed role":  func(l *module.CartLineInput) { setProperty(l, "_qb_role", "") },
		"wrong rule":      func(l *module.CartLineInput) { setProperty(l, "_qb_rule", "other") },
		"wrong source":    func(l *module.CartLineInput) { setProperty(l, "_qb_source_product", "p2") },
		"wrong product":   func(l *module.CartLineInput) { l.Merchandise.ProductVariant.Product.Id = pointer("other") },
		"wrong variant":   func(l *module.CartLineInput) { l.Merchandise.ProductVariant.Sku = pointer("merchant-sku") },
		"missing variant": func(l *module.CartLineInput) { l.Merchandise.ProductVariant.Sku = nil },
		"duplicate role": func(l *module.CartLineInput) {
			l.Properties = append(l.Properties, &module.CartLineProperties{Name: pointer("_qb_role"), Value: pointer("gift")})
		},
		"missing price": func(l *module.CartLineInput) { l.Merchandise.ProductVariant.PriceSet = nil },
		"bad price":     func(l *module.CartLineInput) { l.Merchandise.ProductVariant.PriceSet.ShopMoney.Amount = "+1.00" },
	}
	for name, mutate := range tests {
		t.Run(name, func(t *testing.T) {
			l := accessory("g", "ga", "gift", "a", "p1", 1)
			mutate(l)
			assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 2), l), map[string]v2Target{})
		})
	}
}
func TestV2AccessoriesNeverBecomeMainAndIndependentCaps(t *testing.T) {
	g := testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0))
	b := testOfferModule("multiple", offerItem("b", "gb", 2, 2, "percentage", 5000))
	r := strings.Replace(v2Rule(g, b), `"kind":"products","productIds":["p1","p2"]`, `"kind":"all","productIds":[]`, 1)
	fakeMain := accessory("fake", "ga", "main", "a", "p1", 4)
	assertTargets(t, serializedTargets(t, []string{r}, fakeMain, accessory("g", "ga", "gift", "a", "ga", 1), accessory("b", "gb", "bundle", "b", "ga", 2)), map[string]v2Target{})
	forged := accessory("forged", "p1", "garbage", "a", "p1", 4)
	assertTargets(t, serializedTargets(t, []string{r}, forged, accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{})
	assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 2), accessory("b", "gb", "bundle", "b", "p1", 3)), map[string]v2Target{"g": {1, "10.00", "shop", false}, "b": {1, "5.00", "shop", false}})
}
func TestV2BundlesMultipleAndSingleActualSavings(t *testing.T) {
	a := offerItem("a", "ba", 2, 1, "percentage", 9000)
	b := offerItem("b", "bb", 2, 1, "fixed_amount", 500)
	for _, mode := range []string{"multiple", "single"} {
		t.Run(mode, func(t *testing.T) {
			r := v2Rule("", testOfferModule(mode, a, b))
			one := accessory("a", "ba", "bundle", "a", "p1", 1)
			one.Merchandise.ProductVariant.PriceSet.ShopMoney.Amount = "1.00"
			two := accessory("b", "bb", "bundle", "b", "p1", 1)
			want := map[string]v2Target{"b": {1, "5.00", "shop", false}}
			if mode == "multiple" {
				want["a"] = v2Target{1, "0.90", "shop", false}
			}
			assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 2), one, two), want)
		})
	}
	// Same saving resolves by displayOrder, then exact ruleId; cart order cannot win.
	a = offerItem("a", "ba", 2, 1, "fixed_amount", 500)
	b = offerItem("b", "bb", 2, 1, "fixed_amount", 500)
	r := v2Rule("", testOfferModule("single", b, a))
	assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 2), accessory("b", "bb", "bundle", "b", "p1", 1), accessory("a", "ba", "bundle", "a", "p1", 1)), map[string]v2Target{"a": {1, "5.00", "shop", false}})
}
func TestV2MainAndAccessoriesHaveCompatibleLineTotals(t *testing.T) {
	r := strings.Replace(v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), ""), `"discountType":"none"`, `"discountType":"bundle_fixed_amount","discountValue":500`, 1)
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m1", "p1", "10.00", "9.00", 1), testLine("m2", "p1", "20.00", "18.00", 1), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{"m1": {1, "5.00", "shop", false}, "g": {1, "10.00", "shop", false}})
	// Exact half-up final unit price: 1 cent at 50% has no accessory saving.
	r = v2Rule("", testOfferModule("multiple", offerItem("b", "bb", 2, 2, "percentage", 5000)))
	l := accessory("b", "bb", "bundle", "b", "p1", 2)
	l.Merchandise.ProductVariant.PriceSet.ShopMoney.Amount = "0.01"
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", 2), l), map[string]v2Target{})
}
func TestV2TierTriggersUseHighestReachedTier(t *testing.T) {
	item := strings.Replace(offerItem("a", "ga", 2, 1, "fixed_price", 0), `{"type":"quantity","operator":"gte","quantity":2}`, `{"type":"tiers","tierIds":["two"]}`, 1)
	r := v2Rule(testOfferModule("all_eligible", item), "")
	assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 3), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{})
	assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{"g": {1, "10.00", "shop", false}})
}

func TestV2MalformedNodesDoNotSuppressIndependentValidNode(t *testing.T) {
	good := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), "")
	for _, bad := range []string{
		strings.Replace(good, `"quantity":1,"discountType"`, `"quantity":0,"discountType"`, 1),
		strings.Replace(good, `"discountValue":0`, `"discountValue":null`, 1),
		strings.Replace(good, `"discountValue":0`, `"discountValue":1`, 1),
		strings.Replace(good, `"discountValue":0`, `"discountValue":0,"discountValue":1`, 1),
		strings.Replace(good, `"discountValue":0`, `"discountValue":9007199254740992`, 1),
		strings.Replace(good, `"productId":"ga"`, `"productId":9007199254740993`, 1),
		strings.Replace(good, `"quantity":2}`, `"quantity":2.5}`, 1),
		strings.Replace(good, `"enabled":true`, `"enabled":null`, 1),
		strings.Replace(good, `"enabled":true`, `"enabled":true,"enabled":false`, 1),
		strings.Replace(good, `"allowedVariantIds":["v-ga"]`, `"allowedVariantIds":[]`, 1),
	} {
		t.Run(bad, func(t *testing.T) {
			bad = strings.Replace(bad, `"campaignId":"offer-1"`, `"campaignId":"bad"`, 1)
			assertTargets(t, serializedTargets(t, []string{bad, good}, testLine("m", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{"g": {1, "10.00", "shop", false}})
		})
	}
}
func TestV2MainInvalidQuantitiesAndDuplicateIDsFailClosed(t *testing.T) {
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), "")
	for name, main := range map[string]*module.CartLineInput{
		"zero":      testLine("bad", "p1", "20.00", "18.00", 0),
		"negative":  testLine("bad", "p1", "20.00", "18.00", -1),
		"unsafe":    testLine("bad", "p1", "20.00", "18.00", 9007199254740992),
		"duplicate": testLine("m", "p1", "20.00", "18.00", 1),
	} {
		t.Run(name, func(t *testing.T) {
			assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", 2), main, accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{})
		})
	}
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 1), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{})
}
func TestV2ScopeOwnershipAndLargeStringIDs(t *testing.T) {
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), "")
	assertTargets(t, serializedTargets(t, []string{r, r}, testLine("main", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{})
	wrongScope := testLine("main", "not-in-scope", "20.00", "18.00", 2)
	assertTargets(t, serializedTargets(t, []string{r}, wrongScope, accessory("g", "ga", "gift", "a", "not-in-scope", 1)), map[string]v2Target{})
	large := "12277057487400872661322470"
	r = strings.ReplaceAll(r, `"ga"`, `"`+large+`"`)
	r = strings.ReplaceAll(r, "v-ga", "v-"+large)
	assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 2), accessory("g", large, "gift", "a", "p1", 1)), map[string]v2Target{"g": {1, "10.00", "shop", false}})
}
func TestV2MixedLegacyNodesCannotReuseAccessoryAsMain(t *testing.T) {
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), "")
	legacy := strings.Replace(testRule(`[{"tierId":"one","quantity":1,"discountType":"percentage","discountValue":5000}]`), `"productIds":["p1"]`, `"productIds":["ga"]`, 1)
	assertTargets(t, serializedTargets(t, []string{legacy, r}, testLine("m", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{"g": {1, "10.00", "shop", false}})
	// A malformed v2 node must not let legacy nodes count accessory-marked units.
	bad := strings.Replace(r, `"quantity":1,"discountType"`, `"quantity":0,"discountType"`, 1)
	assertTargets(t, serializedTargets(t, []string{legacy, bad}, testLine("m", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{})
}
func TestV2MoneyModesCannotMixAcrossModulesOrLegacyOutputs(t *testing.T) {
	item := offerItem("b", "bb", 2, 1, "fixed_amount", 500)
	marketItem := strings.Replace(item, `"trigger":`, `"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":200,"currencyCode":"EUR","currencyDecimals":2}},"trigger":`, 1)
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), testOfferModule("multiple", marketItem))
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 1), accessory("b", "bb", "bundle", "b", "p1", 1)), map[string]v2Target{"g": {1, "9.00", "presentment", false}, "b": {1, "2.00", "presentment", false}})
	// Single selection must never numerically compare unlike currencies.
	r = v2Rule("", testOfferModule("single", offerItem("a", "ba", 2, 1, "fixed_amount", 500), marketItem))
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", 2), accessory("a", "ba", "bundle", "a", "p1", 1), accessory("b", "bb", "bundle", "b", "p1", 1)), map[string]v2Target{})
	// Compatible presentment-only nodes use actual EUR price and keep line totals.
	r = v2Rule("", testOfferModule("multiple", marketItem))
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", 2), accessory("b", "bb", "bundle", "b", "p1", 1)), map[string]v2Target{"b": {1, "2.00", "presentment", false}})
	legacy := strings.Replace(testRule(`[{"tierId":"one","quantity":1,"discountType":"fixed_amount","discountValue":100}]`), `"productIds":["p1"]`, `"productIds":["legacy"]`, 1)
	assertTargets(t, serializedTargets(t, []string{legacy, r}, testLine("legacy", "legacy", "10.00", "9.00", 1), testLine("m", "p1", "20.00", "18.00", 2), accessory("b", "bb", "bundle", "b", "p1", 1)), map[string]v2Target{"legacy": {1, "1.00", "shop", true}})
}
func TestV2QuantityOperatorsAndCapsReduction(t *testing.T) {
	for _, tc := range []struct {
		op       string
		qty      int64
		discount bool
	}{{"eq", 2, true}, {"eq", 3, false}, {"gt", 2, false}, {"gt", 3, true}, {"gte", 3, true}} {
		item := strings.Replace(offerItem("b", "bb", 2, 2, "fixed_amount", 999999), `"operator":"gte"`, `"operator":"`+tc.op+`"`, 1)
		r := v2Rule("", testOfferModule("multiple", item))
		want := map[string]v2Target{}
		if tc.discount {
			want["b"] = v2Target{1, "10.00", "shop", false}
		}
		assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", tc.qty), accessory("b", "bb", "bundle", "b", "p1", 3)), want)
	}
}

func TestV2MissingCurrencyPrecisionNeverCreatesFreeItems(t *testing.T) {
	r := strings.Replace(v2Rule("", testOfferModule("multiple", offerItem("b", "bb", 2, 1, "fixed_amount", 500))), `"storeCurrencyDecimals":2,`, "", 1)
	b := accessory("b", "bb", "bundle", "b", "p1", 1)
	b.Merchandise.ProductVariant.PriceSet.ShopMoney.Amount = "10"
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20", "18", 2), b), map[string]v2Target{})
}
func TestV1StillIgnoresUnrecognizedOfferFields(t *testing.T) {
	r := strings.TrimSuffix(testRule(`[{"tierId":"one","quantity":1,"discountType":"fixed_amount","discountValue":100}]`), "}") + `,"gifts":"unknown legacy extension","bundles":false}`
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "10.00", "9.00", 1)), map[string]v2Target{"m": {1, "1.00", "shop", true}})
}

func TestV2EmptyAccessoryLineIDAndUnrepresentableTotalsFailClosed(t *testing.T) {
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 2, "fixed_price", 0)), "")
	blank := accessory("", "ga", "gift", "a", "p1", 1)
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", 2), blank), map[string]v2Target{})
	huge := accessory("g", "ga", "gift", "a", "p1", 2)
	huge.Merchandise.ProductVariant.PriceSet.ShopMoney.Amount = "92233720368547758.07"
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", 2), huge), map[string]v2Target{})
}
func TestV2PreservesMainCampaignAmountsAcrossDiscountKinds(t *testing.T) {
	for _, tc := range []struct {
		kind   string
		value  int
		amount string
	}{{"percentage", 2500, "5.00"}, {"fixed_amount", 500, "10.00"}, {"fixed_price", 500, "10.00"}, {"bundle_fixed_amount", 500, "5.00"}, {"bundle_fixed_price", 500, "15.00"}} {
		t.Run(tc.kind, func(t *testing.T) {
			r := strings.Replace(v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), ""), `"discountType":"none"`, fmt.Sprintf(`"discountType":%q,"discountValue":%d`, tc.kind, tc.value), 1)
			assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "10.00", "9.00", 2), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{"m": {2, tc.amount, "shop", false}, "g": {1, "10.00", "shop", false}})
		})
	}
}
func TestV2CollectionOwnershipUsesActualMembership(t *testing.T) {
	r := strings.Replace(v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), ""), `"kind":"products","productIds":["p1","p2"]`, `"kind":"collections","collectionIds":["c1"],"resolvedProductIds":["p1"]`, 1)
	m := testLine("m", "p1", "20.00", "18.00", 2)
	assertTargets(t, serializedTargets(t, []string{r}, m, accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{})
	m.Merchandise.ProductVariant.Product.InCollections = []*module.CollectionMembership{{CollectionId: pointer("c1"), IsMember: pointer(true)}}
	assertTargets(t, serializedTargets(t, []string{r}, m, accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{"g": {1, "10.00", "shop", false}})
}

func TestV2PooledCapAllowsSingleSourceAccessoryLine(t *testing.T) {
	for _, role := range []string{"gift", "bundle"} {
		for _, qty := range []int64{1, 2, 3} {
			t.Run(fmt.Sprintf("%s/%d", role, qty), func(t *testing.T) {
				item := offerItem("a", "ga", 2, 1, "fixed_price", 0)
				gifts, bundles := "", ""
				if role == "gift" {
					gifts = testOfferModule("all_eligible", item)
				} else {
					bundles = testOfferModule("multiple", item)
				}
				r := v2Rule(gifts, bundles)
				wantQ := qty
				if wantQ > 2 {
					wantQ = 2
				}
				amount := "10.00"
				if wantQ == 2 {
					amount = "20.00"
				}
				assertTargets(t, serializedTargets(t, []string{r}, testLine("m1", "p1", "20.00", "18.00", 2), testLine("m2", "p2", "20.00", "18.00", 2), accessory("g", "ga", role, "a", "p1", qty)), map[string]v2Target{"g": {wantQ, amount, "shop", false}})
			})
		}
	}
	// A valid source must itself qualify: another Product's contribution does not
	// turn a forged or nonqualifying source into a legitimate accessory line.
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), "")
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m1", "p1", "20.00", "18.00", 1), testLine("m2", "p2", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{})
}
func TestV2SingleSelectsOneRuleByAggregateLegalSavings(t *testing.T) {
	a := offerItem("a", "ba", 2, 1, "percentage", 5000)
	b := offerItem("b", "bb", 2, 1, "percentage", 5000)
	r := v2Rule("", testOfferModule("single", b, a))
	for _, tc := range []struct {
		name   string
		prices []string
		want   map[string]v2Target
	}{
		// A wins source1 individually; B wins source2 and aggregate (6 > 5.5).
		{"aggregate", []string{"10.00", "1.00", "2.00", "10.00"}, map[string]v2Target{"b1": {1, "1.00", "shop", false}, "b2": {1, "5.00", "shop", false}}},
		// Equal aggregate reduction chooses the lower displayOrder then rule ID.
		{"tie", []string{"10.00", "2.00", "2.00", "10.00"}, map[string]v2Target{"a1": {1, "5.00", "shop", false}, "a2": {1, "1.00", "shop", false}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			lines := []*module.CartLineInput{accessory("a1", "ba", "bundle", "a", "p1", 1), accessory("a2", "ba", "bundle", "a", "p2", 1), accessory("b1", "bb", "bundle", "b", "p1", 1), accessory("b2", "bb", "bundle", "b", "p2", 1)}
			for i, l := range lines {
				l.Merchandise.ProductVariant.PriceSet.ShopMoney.Amount = tc.prices[i]
			}
			lines = append(lines, testLine("m1", "p1", "20.00", "18.00", 2), testLine("m2", "p2", "20.00", "18.00", 2))
			assertTargets(t, serializedTargets(t, []string{r}, lines...), tc.want)
		})
	}
	// Distinct displayOrder wins an aggregate tie even when rule IDs sort first.
	b = strings.Replace(b, `"displayOrder":2`, `"displayOrder":1`, 1)
	r = v2Rule("", testOfferModule("single", a, b))
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m1", "p1", "20.00", "18.00", 2), testLine("m2", "p2", "20.00", "18.00", 2), accessory("a", "ba", "bundle", "a", "p1", 2), accessory("b", "bb", "bundle", "b", "p2", 2)), map[string]v2Target{"b": {2, "10.00", "shop", false}})
}
func TestV1NeverCountsStaleOrMalformedProtocolAccessories(t *testing.T) {
	legacy := testRule(`[{"tierId":"two","quantity":2,"discountType":"fixed_amount","discountValue":100}]`)
	malformed := strings.TrimSuffix(v2Rule("", ""), "}") + `,"gifts":"invalid"}`
	for _, tc := range []struct {
		name  string
		rules []string
	}{
		{"no current v2", []string{legacy}},
		{"malformed v2 module", []string{legacy, malformed}},
	} {
		for _, role := range []string{"gift", "bundle", "invalid"} {
			t.Run(tc.name+"/"+role, func(t *testing.T) {
				stale := accessory("stale", "p1", role, "gone-rule", "p1", 4)
				assertTargets(t, serializedTargets(t, tc.rules, testLine("plain", "p1", "10.00", "9.00", 1), stale), map[string]v2Target{})
				// Preserve the original v1 output for ordinary main units.
				assertTargets(t, serializedTargets(t, tc.rules, testLine("plain", "p1", "10.00", "9.00", 2), stale), map[string]v2Target{"plain": {2, "1.00", "shop", true}})
			})
		}
	}
}

func TestV2LegacyBundleQuantityFixedOne(t *testing.T) {
	r := v2Rule("", testOfferModule("multiple", offerItem("b", "gb", 2, 3, "percentage", 5000)))
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m1", "p1", "20.00", "18.00", 2), accessory("b", "gb", "bundle", "b", "p1", 3)), map[string]v2Target{"b": {1, "5.00", "shop", false}})
	assertTargets(t, serializedTargets(t, []string{r}, testLine("m1", "p1", "20.00", "18.00", 2), testLine("m2", "p2", "20.00", "18.00", 2), accessory("b", "gb", "bundle", "b", "p1", 3)), map[string]v2Target{"b": {2, "10.00", "shop", false}})
}

func TestCartBadgeMetadataDoesNotChangeDiscountEligibility(t *testing.T) {
	rule := strings.Replace(v2Rule("", ""), `"discountType":"none"`, `"discountType":"bundle_fixed_amount","discountValue":500`, 1)
	line := testLine("main", "p1", "10.00", "9.00", 2)
	before := serializedTargets(t, []string{rule}, line)
	if len(before) == 0 {
		t.Fatal("fixture must receive an actual discount")
	}
	line.Properties = []*module.CartLineProperties{{Name: pointer("_quantity_breaks_badge"), Value: pointer(`{"version":1,"campaignId":"offer-1","productId":"p1"}`), Type: pointer("text"), RoleVisibility: pointer("none")}}
	after := serializedTargets(t, []string{rule}, line)
	if !reflect.DeepEqual(before, after) {
		t.Fatalf("badge metadata changed discount: before=%v after=%v", before, after)
	}
}

func TestV2ProductMayBeOrdinaryMainAndAccessoryOnSeparateLines(t *testing.T) {
	r := strings.Replace(v2Rule(testOfferModule("all_eligible", offerItem("self", "p1", 2, 1, "fixed_price", 0), offerItem("other", "ga", 2, 1, "fixed_price", 0)), ""), `"discountType":"none"`, `"discountType":"percentage","discountValue":1000`, 1)
	assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 2), accessory("self", "p1", "gift", "self", "p1", 1), accessory("other", "ga", "gift", "other", "p1", 1)), map[string]v2Target{"main": {2, "4.00", "shop", false}, "other": {1, "10.00", "shop", false}})
	assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 1), accessory("self", "p1", "gift", "self", "p1", 4)), map[string]v2Target{})
	assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 2), testLine("other-main", "p2", "20.00", "18.00", 2), accessory("self", "p1", "gift", "self", "p2", 1)), map[string]v2Target{"main": {2, "4.00", "shop", false}, "other-main": {2, "4.00", "shop", false}, "self": {1, "10.00", "shop", false}})
}

func TestV2BundleProductKeepsMainDiscountWithoutSelfQualification(t *testing.T) {
	r := strings.Replace(v2Rule("", testOfferModule("multiple", offerItem("self", "p1", 2, 1, "percentage", 5000), offerItem("other", "gb", 2, 1, "percentage", 5000))), `"discountType":"none"`, `"discountType":"percentage","discountValue":1000`, 1)
	main := testLine("main", "p1", "20.00", "18.00", 2)
	assertTargets(t, serializedTargets(t, []string{r}, main, accessory("self", "p1", "bundle", "self", "p1", 1), accessory("other", "gb", "bundle", "other", "p1", 1)), map[string]v2Target{"main": {2, "4.00", "shop", false}, "other": {1, "5.00", "shop", false}})
	// Marked main rows use the same eligible pool; rule/context identifiers still stay validated.
	marked := accessory("main", "p1", "main", "", "p1", 2)
	marked.Merchandise.ProductVariant.PriceSet.ShopMoney.Amount = "20.00"
	assertTargets(t, serializedTargets(t, []string{r}, marked, accessory("other", "gb", "bundle", "other", "p1", 1)), map[string]v2Target{"main": {2, "4.00", "shop", false}, "other": {1, "5.00", "shop", false}})
}

func TestV2NeutralMoneyFollowsMarketFixedAmounts(t *testing.T) {
	gift := testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0))
	bundle := testOfferModule("multiple", offerItem("b", "bb", 2, 1, "percentage", 2500))
	r := v2Rule(gift, bundle)
	r = strings.Replace(r, `{"tierId":"two","quantity":2,"discountType":"none"}`, `{"tierId":"two","quantity":2,"discountType":"percentage","discountValue":1000}`, 1)
	r = strings.Replace(r, `{"tierId":"three","quantity":3,"discountType":"none"}`, `{"tierId":"three","quantity":3,"discountType":"fixed_amount","discountValue":1000,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":200,"currencyCode":"EUR","currencyDecimals":2}}}`, 1)
	for _, q := range []int64{2, 3} {
		mainAmount, giftAmount, bundleAmount, mode := "4.00", "10.00", "2.50", "shop"
		if q == 3 {
			mainAmount, giftAmount, bundleAmount, mode = "6.00", "9.00", "2.25", "presentment"
		}
		assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", q), accessory("g", "ga", "gift", "a", "p1", 1), accessory("b", "bb", "bundle", "b", "p1", 1)), map[string]v2Target{"m": {q, mainAmount, mode, false}, "g": {1, giftAmount, mode, false}, "b": {1, bundleAmount, mode, false}})
	}
}

func TestV2NeutralMoneyZeroDecimalMarket(t *testing.T) {
	r := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), testOfferModule("multiple", offerItem("b", "bb", 2, 1, "percentage", 2500)))
	r = strings.Replace(r, `{"tierId":"two","quantity":2,"discountType":"none"}`, `{"tierId":"two","quantity":2,"discountType":"percentage","discountValue":1000}`, 1)
	r = strings.Replace(r, `{"tierId":"three","quantity":3,"discountType":"none"}`, `{"tierId":"three","quantity":3,"discountType":"fixed_amount","discountValue":1000,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":200,"currencyCode":"JPY","currencyDecimals":0}}}`, 1)
	m, g, b := testLine("m", "p1", "20.00", "1800", 3), accessory("g", "ga", "gift", "a", "p1", 1), accessory("b", "bb", "bundle", "b", "p1", 1)
	for _, l := range []*module.CartLineInput{m, g, b} {
		l.Merchandise.ProductVariant.PriceSet.PresentmentMoney.CurrencyCode = "JPY"
	}
	g.Merchandise.ProductVariant.PriceSet.PresentmentMoney.Amount = "900"
	b.Merchandise.ProductVariant.PriceSet.PresentmentMoney.Amount = "900"
	assertTargets(t, serializedTargets(t, []string{r}, m, g, b), map[string]v2Target{"m": {3, "600", "presentment", false}, "g": {1, "900", "presentment", false}, "b": {1, "225", "presentment", false}})
}

func TestV2UnusedMarketBundleDoesNotChangeMainMoney(t *testing.T) {
	item := offerItem("market-bundle", "bb", 2, 1, "fixed_price", 500)
	item = strings.TrimSuffix(item, "}") + `,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":400,"currencyCode":"EUR","currencyDecimals":2}}}`
	rule := strings.Replace(v2Rule("", testOfferModule("multiple", item)), `"discountType":"none"`, `"discountType":"percentage","discountValue":1000`, 1)
	for _, name := range []string{"absent", "unmatched", "locked", "no-saving"} {
		t.Run(name, func(t *testing.T) {
			r := rule
			lines := []*module.CartLineInput{testLine("main", "p1", "20.00", "18.00", 2)}
			if name != "absent" {
				b := accessory("bundle", "bb", "bundle", "market-bundle", "p1", 1)
				if name == "unmatched" {
					setProperty(b, "_qb_rule", "another-rule")
				}
				if name == "locked" {
					r = strings.Replace(r, `"operator":"gte","quantity":2`, `"operator":"gte","quantity":3`, 1)
				}
				if name == "no-saving" {
					b.Merchandise.ProductVariant.PriceSet.PresentmentMoney.Amount = "3.00"
				}
				lines = append(lines, b)
			}
			assertTargets(t, serializedTargets(t, []string{r}, lines...), map[string]v2Target{"main": {2, "4.00", "shop", false}})
		})
	}
	assertTargets(t, serializedTargets(t, []string{rule}, testLine("main", "p1", "20.00", "18.00", 2), accessory("bundle", "bb", "bundle", "market-bundle", "p1", 1)), map[string]v2Target{"main": {2, "3.60", "presentment", false}, "bundle": {1, "5.00", "presentment", false}})
}

func TestV2UnselectedMarketBundleDoesNotChooseMoney(t *testing.T) {
	item := strings.TrimSuffix(offerItem("market", "bb", 2, 1, "fixed_price", 500), "}") + `,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":400,"currencyCode":"EUR","currencyDecimals":2}}}`
	r := strings.Replace(v2Rule("", testOfferModule("single", item, offerItem("free", "bc", 2, 1, "fixed_price", 0))), `"discountType":"none"`, `"discountType":"percentage","discountValue":1000`, 1)
	assertTargets(t, serializedTargets(t, []string{r}, testLine("main", "p1", "20.00", "18.00", 2), accessory("market", "bb", "bundle", "market", "p1", 1), accessory("free", "bc", "bundle", "free", "p1", 1)), map[string]v2Target{"main": {2, "4.00", "shop", false}, "free": {1, "10.00", "shop", false}})
}

func TestV2MutuallyExclusiveMoneyTiersMatchOnlyTheirUnlockedBundles(t *testing.T) {
	a := strings.Replace(offerItem("auto", "ba", 2, 1, "fixed_amount", 100), `"type":"quantity","operator":"gte","quantity":2`, `"type":"tiers","tierIds":["two"]`, 1)
	b := strings.Replace(offerItem("market", "bb", 3, 1, "fixed_amount", 100), `"type":"quantity","operator":"gte","quantity":3`, `"type":"tiers","tierIds":["three"]`, 1)
	b = strings.TrimSuffix(b, "}") + `,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":200,"currencyCode":"EUR","currencyDecimals":2}}}`
	r := v2Rule(testOfferModule("all_eligible", offerItem("gift", "ga", 2, 1, "fixed_price", 0)), testOfferModule("multiple", a, b))
	r = strings.Replace(r, `"productIds":["p1","p2"]`, `"productIds":["p1"]`, 1)
	r = strings.Replace(r, `{"tierId":"two","quantity":2,"discountType":"none"}`, `{"tierId":"two","quantity":2,"discountType":"fixed_amount","discountValue":100}`, 1)
	r = strings.Replace(r, `{"tierId":"three","quantity":3,"discountType":"none"}`, `{"tierId":"three","quantity":3,"discountType":"fixed_amount","discountValue":100,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":200,"currencyCode":"EUR","currencyDecimals":2}}}`, 1)
	for _, tc := range []struct {
		quantity int64
		want     map[string]v2Target
	}{
		{2, map[string]v2Target{"m": {2, "2.00", "shop", false}, "g": {1, "10.00", "shop", false}, "a": {1, "1.00", "shop", false}}},
		{3, map[string]v2Target{"m": {3, "6.00", "presentment", false}, "g": {1, "9.00", "presentment", false}, "b": {1, "2.00", "presentment", false}}},
	} {
		t.Run(fmt.Sprint(tc.quantity), func(t *testing.T) {
			assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", tc.quantity), accessory("g", "ga", "gift", "gift", "p1", 1), accessory("a", "ba", "bundle", "auto", "p1", 1), accessory("b", "bb", "bundle", "market", "p1", 1)), tc.want)
		})
	}
}

func TestV2BundleFollowsActualFixedTierMarketMode(t *testing.T) {
	item := strings.TrimSuffix(offerItem("a", "ba", 2, 1, "fixed_price", 500), "}") + `,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":400,"currencyCode":"EUR","currencyDecimals":2}}}`
	r := v2Rule("", testOfferModule("multiple", item))
	r = strings.Replace(r, `{"tierId":"two","quantity":2,"discountType":"none"}`, `{"tierId":"two","quantity":2,"discountType":"fixed_amount","discountValue":100}`, 1)
	r = strings.Replace(r, `{"tierId":"three","quantity":3,"discountType":"none"}`, `{"tierId":"three","quantity":3,"discountType":"fixed_amount","discountValue":100,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":200,"currencyCode":"EUR","currencyDecimals":2}}}`, 1)
	for _, tc := range []struct {
		q    int64
		want map[string]v2Target
	}{
		{2, map[string]v2Target{"m": {2, "2.00", "shop", false}, "a": {1, "5.00", "shop", false}}},
		{3, map[string]v2Target{"m": {3, "6.00", "presentment", false}, "a": {1, "5.00", "presentment", false}}},
	} {
		t.Run(fmt.Sprint(tc.q), func(t *testing.T) {
			assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", tc.q), accessory("a", "ba", "bundle", "a", "p1", 1)), tc.want)
		})
	}
	missing := strings.Replace(r, `,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":400,"currencyCode":"EUR","currencyDecimals":2}}`, "", 1)
	main := testLine("m", "p1", "20.00", "18.00", 3)
	assertTargets(t, serializedTargets(t, []string{missing}, main), map[string]v2Target{"m": {3, "6.00", "presentment", false}})
	assertTargets(t, serializedTargets(t, []string{missing}, main, accessory("a", "ba", "bundle", "a", "p1", 1)), map[string]v2Target{})
	wrongVariant := accessory("a", "ba", "bundle", "a", "p1", 1)
	wrongVariant.Merchandise.ProductVariant.Sku = pointer("not-allowed")
	assertTargets(t, serializedTargets(t, []string{missing}, main, wrongVariant), map[string]v2Target{"m": {3, "6.00", "presentment", false}})
	// A source Product with a different monetary context cannot mint extra base-
	// currency quota, even when its main fixed price earns no actual reduction.
	pooled := strings.Replace(r, `"discountType":"fixed_amount","discountValue":100,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":200`, `"discountType":"fixed_price","discountValue":100,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":2000`, 1)
	assertTargets(t, serializedTargets(t, []string{pooled}, testLine("m", "p1", "20.00", "18.00", 2), testLine("n", "p2", "20.00", "18.00", 3), accessory("a", "ba", "bundle", "a", "p1", 2)), map[string]v2Target{"m": {2, "2.00", "shop", false}, "a": {1, "5.00", "shop", false}})
}

func TestV2NeutralFollowTierBundlesPoolAndNormalizeAcrossSourceContexts(t *testing.T) {
	for _, typ := range []string{"fixed_price", "percentage"} {
		t.Run(typ, func(t *testing.T) {
			amount, each := 0, "10.00"
			if typ == "percentage" {
				amount, each = 2500, "2.50"
			}
			r := v2Rule("", testOfferModule("multiple", offerItem("a", "ba", 2, 1, typ, amount)))
			r = strings.Replace(r, `{"tierId":"two","quantity":2,"discountType":"none"}`, `{"tierId":"two","quantity":2,"discountType":"fixed_amount","discountValue":0}`, 1)
			r = strings.Replace(r, `{"tierId":"three","quantity":3,"discountType":"none"}`, `{"tierId":"three","quantity":3,"discountType":"fixed_amount","discountValue":0,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":0,"currencyCode":"EUR","currencyDecimals":2}}}`, 1)
			mains := []*module.CartLineInput{testLine("m", "p1", "20.00", "18.00", 2), testLine("n", "p2", "20.00", "18.00", 3)}
			lines := append(append([]*module.CartLineInput{}, mains...), accessory("a1", "ba", "bundle", "a", "p1", 1), accessory("a2", "ba", "bundle", "a", "p2", 1))
			assertTargets(t, serializedTargets(t, []string{r}, lines...), map[string]v2Target{"a1": {1, each, "shop", false}, "a2": {1, each, "shop", false}})
			lines[len(lines)-1].Merchandise.ProductVariant.PriceSet.PresentmentMoney = nil
			assertTargets(t, serializedTargets(t, []string{r}, lines...), map[string]v2Target{"a1": {1, each, "shop", false}, "a2": {1, each, "shop", false}})
			total := "20.00"
			if typ == "percentage" {
				total = "5.00"
			}
			assertTargets(t, serializedTargets(t, []string{r}, append(mains, accessory("a", "ba", "bundle", "a", "p1", 2))...), map[string]v2Target{"a": {2, total, "shop", false}})
		})
	}
}

func TestV2FollowTierFreeAndMarketBundleLinesShareCompatibleOutput(t *testing.T) {
	for _, selection := range []string{"single", "multiple"} {
		t.Run(selection, func(t *testing.T) {
			item := strings.TrimSuffix(offerItem("a", "ba", 2, 1, "fixed_price", 0), "}") + `,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":400,"currencyCode":"EUR","currencyDecimals":2}}}`
			r := v2Rule("", testOfferModule(selection, item))
			r = strings.Replace(r, `{"tierId":"two","quantity":2,"discountType":"none"}`, `{"tierId":"two","quantity":2,"discountType":"fixed_amount","discountValue":0}`, 1)
			r = strings.Replace(r, `{"tierId":"three","quantity":3,"discountType":"none"}`, `{"tierId":"three","quantity":3,"discountType":"fixed_amount","discountValue":0,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":0,"currencyCode":"EUR","currencyDecimals":2}}}`, 1)
			assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", 2), testLine("n", "p2", "20.00", "18.00", 3), accessory("a1", "ba", "bundle", "a", "p1", 1), accessory("a2", "ba", "bundle", "a", "p2", 1)), map[string]v2Target{"a1": {1, "9.00", "presentment", false}, "a2": {1, "5.00", "presentment", false}})
		})
	}
}

func TestV2FixedAmountBundleKeepsItsOwnMarketReduction(t *testing.T) {
	item := strings.TrimSuffix(offerItem("a", "ba", 2, 1, "fixed_amount", 200), "}") + `,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":300,"currencyCode":"EUR","currencyDecimals":2}}}`
	r := v2Rule("", testOfferModule("multiple", item))
	r = strings.Replace(r, `{"tierId":"two","quantity":2,"discountType":"none"}`, `{"tierId":"two","quantity":2,"discountType":"fixed_amount","discountValue":100}`, 1)
	r = strings.Replace(r, `{"tierId":"three","quantity":3,"discountType":"none"}`, `{"tierId":"three","quantity":3,"discountType":"fixed_amount","discountValue":100,"marketOverrides":{"market-eu":{"mode":"specified_amount","amountMinor":200,"currencyCode":"EUR","currencyDecimals":2}}}`, 1)
	for _, tc := range []struct {
		q            int64
		amount, mode string
		main         string
	}{{2, "2.00", "shop", "2.00"}, {3, "3.00", "presentment", "6.00"}} {
		t.Run(fmt.Sprint(tc.q), func(t *testing.T) {
			assertTargets(t, serializedTargets(t, []string{r}, testLine("m", "p1", "20.00", "18.00", tc.q), accessory("a", "ba", "bundle", "a", "p1", 1)), map[string]v2Target{"m": {tc.q, tc.main, tc.mode, false}, "a": {1, tc.amount, tc.mode, false}})
		})
	}
}

func TestNewestGiftCollectionOwnsMainLine(t *testing.T) {
	r := v2Rule(testOfferModule("all_eligible", offerItem("g", "gift", 2, 1, "fixed_price", 0)), "")
	r = strings.ReplaceAll(r, `"discountType":"none"`, `"discountType":"percentage","discountValue":1000`)
	r = strings.Replace(r, `"kind":"products","productIds":["p1","p2"]`, `"kind":"collections","collectionIds":["one"]`, 1)
	newer := strings.Replace(r, `"schemaVersion":2`, `"schemaVersion":2,"createdAtMs":2000`, 1)
	older := strings.NewReplacer("offer-1", "offer-2", "one", "two", "2000", "1000").Replace(newer)
	line := testLine("main", "p1", "10.05", "10.05", 2)
	line.Merchandise.ProductVariant.Product.InCollections = []*module.CollectionMembership{
		{CollectionId: pointer("one"), IsMember: pointer(true)},
		{CollectionId: pointer("two"), IsMember: pointer(true)},
	}
	out := EvaluateDiscounts(testRequestWithRules([]string{older, newer}, line))
	if len(out.Discounts) != 1 || *out.Discounts[0].PriceRuleId != "rule-2" || *out.Discounts[0].Targets[0].Value.FixedAmount.Amount != "2.02" {
		t.Fatalf("expected newest collection and a 2.02 discount, got %+v", out)
	}
}
