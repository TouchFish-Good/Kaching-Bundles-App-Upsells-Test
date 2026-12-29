package discount

import (
	"strings"
	"testing"

	"github.com/shoplinedev/function-extensions-template/templates/product-discount-customizations/module"
)

func TestCampaignLocalExclusions(t *testing.T) {
	base := testRule(`[{"tierId":"two","quantity":2,"discountType":"percentage","discountValue":1000}]`)
	scoped := func(id, scope string) string {
		return strings.Replace(strings.Replace(base, `"offer-1"`, `"`+id+`"`, 1), `"kind":"products","productIds":["p1"],"excludedProductIds":[]`, scope, 1)
	}
	line := testLine("main", "p1", "100.00", "90.00", 2)
	line.Merchandise.ProductVariant.Product.InCollections = []*module.CollectionMembership{{CollectionId: pointer("c1"), IsMember: pointer(true)}}
	all := scoped("all", `"kind":"all","excludedProductIds":[]`)
	allEx := scoped("allEx", `"kind":"all","excludedProductIds":["p1"]`)
	cat := scoped("cat", `"kind":"collections","collectionIds":["c1"],"excludedProductIds":[]`)

	older := scoped("z", `"kind":"all","excludedProductIds":["p2"]`)
	newer := strings.Replace(scoped("a", `"kind":"all","excludedProductIds":["p3"]`), `"schemaVersion":1`, `"schemaVersion":1,"createdAtMs":200`, 1)
	t.Run("missing membership cannot fall through to global pricing", func(t *testing.T) {
		unknown := testLine("unknown", "p1", "100.00", "90.00", 2)
		result := EvaluateDiscounts(testRequestWithRules([]string{cat, newer, all}, unknown))
		if len(result.Discounts) != 0 {
			t.Fatal("missing collection input awarded an unverified discount")
		}
		for _, partial := range []*module.CollectionMembership{
			{CollectionId: pointer("other"), IsMember: pointer(false)},
			{CollectionId: pointer("c1")},
		} {
			unknown.Merchandise.ProductVariant.Product.InCollections = []*module.CollectionMembership{partial}
			if len(EvaluateDiscounts(testRequestWithRules([]string{cat, newer, all}, unknown)).Discounts) != 0 {
				t.Fatal("partial input awarded global pricing")
			}
		}
		unknown.Merchandise.ProductVariant.Product.InCollections = []*module.CollectionMembership{{CollectionId: pointer("c1"), IsMember: pointer(false)}}
		result = EvaluateDiscounts(testRequestWithRules([]string{cat, newer, all}, unknown))
		if len(result.Discounts) != 1 || *result.Discounts[0].PriceRuleId != "rule-2" {
			t.Fatal("verified non-member must use newest eligible exclusion")
		}
	})
	for _, tc := range []struct {
		name  string
		rules []string
		want  string
	}{
		{"fallback", []string{allEx, all}, "rule-2"},
		{"newest eligible", []string{older, all, newer, allEx}, "rule-3"},
		{"input order independent", []string{newer, older, all}, "rule-1"},
		{"collection", []string{newer, cat, all}, "rule-2"},
		{"explicit", []string{newer, cat, base, all}, "rule-3"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := EvaluateDiscounts(testRequestWithRules(tc.rules, line))
			if len(r.Discounts) != 1 || *r.Discounts[0].PriceRuleId != tc.want {
				t.Fatalf("want %s, got %v", tc.want, r.Discounts)
			}
		})
	}
}

func TestExclusionScopeAlsoOwnsAccessoryQualification(t *testing.T) {
	gift := v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), "")
	gift = strings.Replace(gift, `"kind":"products","productIds":["p1","p2"],"excludedProductIds":[]`, `"kind":"all","excludedProductIds":["p2"]`, 1)
	fallback := strings.Replace(testRule(`[{"tierId":"one","quantity":1,"discountType":"none"}]`), `"kind":"products","productIds":["p1"]`, `"kind":"all"`, 1)
	fallback = strings.Replace(fallback, `"offer-1"`, `"fallback"`, 1)
	assertTargets(t, serializedTargets(t, []string{fallback, gift}, testLine("m", "p1", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p1", 1)), map[string]v2Target{"g": {1, "10.00", "shop", false}})
	assertTargets(t, serializedTargets(t, []string{fallback, gift}, testLine("m", "p2", "20.00", "18.00", 2), accessory("g", "ga", "gift", "a", "p2", 1)), map[string]v2Target{})
}

func TestRepricePriorCampaignMainWithoutTransferringGiftEligibility(t *testing.T) {
	rule := strings.ReplaceAll(v2Rule(testOfferModule("all_eligible", offerItem("a", "ga", 2, 1, "fixed_price", 0)), ""), `"discountType":"none"`, `"discountType":"percentage","discountValue":1000`)
	old := accessory("old", "p1", "main", "", "p1", 2)
	setProperty(old, "_qb_campaign", "old-campaign")
	pastGift := accessory("previous-gift", "ga", "gift", "a", "p1", 1)
	setProperty(pastGift, "_qb_campaign", "old-campaign")
	currentGift := accessory("new-gift", "ga", "gift", "a", "p1", 1)
	assertTargets(t, serializedTargets(t, []string{rule}, old, pastGift, currentGift), map[string]v2Target{"old": {2, "2.00", "shop", false}})
	ordinary := testLine("cart", "p1", "10.00", "9.00", 1)
	assertTargets(t, serializedTargets(t, []string{rule}, old, ordinary, currentGift), map[string]v2Target{"old": {2, "2.00", "shop", false}, "cart": {1, "1.00", "shop", false}})
	setProperty(old, "_qb_source_product", "p2")
	assertTargets(t, serializedTargets(t, []string{rule}, old, ordinary, currentGift), map[string]v2Target{})
}

func TestUnknownCollectionOnlyBlocksLowerRankedPrices(t *testing.T) {
	base := testRule(`[{"tierId":"one","quantity":1,"discountType":"percentage","discountValue":1000}]`)
	old := strings.Replace(base, `"kind":"products","productIds":["p1"]`, `"kind":"collections","collectionIds":["c1"]`, 1)
	newer := strings.Replace(strings.Replace(strings.Replace(old, `"c1"`, `"c2"`, 1), `"offer-1"`, `"offer-2"`, 1), `"schemaVersion":1`, `"schemaVersion":1,"createdAtMs":200`, 1)
	for _, tc := range []struct {
		name  string
		rules []string
		known string
		want  string
	}{
		{"unknown newer", []string{old, newer}, "c1", ""},
		{"reverse order", []string{newer, old}, "c1", ""},
		{"unknown older", []string{old, newer}, "c2", "rule-2"},
		{"explicit still wins", []string{old, newer, base}, "c1", "rule-3"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			line := testLine("main", "p1", "10.00", "9.00", 1)
			line.Merchandise.ProductVariant.Product.InCollections = []*module.CollectionMembership{{CollectionId: pointer(tc.known), IsMember: pointer(true)}}
			r := EvaluateDiscounts(testRequestWithRules(tc.rules, line))
			if tc.want == "" && len(r.Discounts) != 0 || tc.want != "" && (len(r.Discounts) != 1 || *r.Discounts[0].PriceRuleId != tc.want) {
				t.Fatalf("expected winner %q, got %v", tc.want, r.Discounts)
			}
		})
	}
}
