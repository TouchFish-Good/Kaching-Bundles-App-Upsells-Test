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
