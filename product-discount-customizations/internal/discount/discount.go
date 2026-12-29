package discount

import (
	"math"
	"strconv"
	"strings"

	"github.com/mailru/easyjson"
	"github.com/shoplinedev/function-extensions-template/templates/product-discount-customizations/module"
)

type ruleScope struct {
	Kind               string   `json:"kind"`
	ProductIDs         []string `json:"productIds"`
	CollectionIDs      []string `json:"collectionIds"`
	ResolvedProductIDs []string `json:"resolvedProductIds"`
	ExcludedProductIDs []string `json:"excludedProductIds"`
}

type marketOverride struct {
	Mode             string `json:"mode"`
	AmountMinor      *int64 `json:"amountMinor"`
	CurrencyCode     string `json:"currencyCode"`
	CurrencyDecimals *int   `json:"currencyDecimals"`
}

type discountTier struct {
	TierID          string                    `json:"tierId"`
	Quantity        int64                     `json:"quantity"`
	DiscountType    string                    `json:"discountType"`
	DiscountValue   *int64                    `json:"discountValue"`
	MarketOverrides map[string]marketOverride `json:"marketOverrides"`
}

type discountRule struct {
	CreatedAtMs            int64          `json:"createdAtMs"`
	SchemaVersion          int            `json:"schemaVersion"`
	CampaignID             string         `json:"campaignId"`
	StoreCurrencyCode      string         `json:"storeCurrencyCode"`
	StoreCurrencyDecimals  int            `json:"storeCurrencyDecimals"`
	Scope                  ruleScope      `json:"scope"`
	Tiers                  []discountTier `json:"tiers"`
	Gifts                  *offerModule   `json:"gifts"`
	Bundles                *offerModule   `json:"bundles"`
	giftsJSON, bundlesJSON []byte
	hasCurrencyDecimals    bool
}

type ruleNode struct {
	node *module.DiscountNode
	rule discountRule
}

type candidate struct {
	discounts []*module.ProductDiscount
}

type outputBucketKey struct {
	mode     string
	currency string
	decimals int
	perItem  bool
}

type productRuleMatch struct {
	priority    int
	count       int
	campaignID  string
	createdAtMs int64
}

// Categories and all-except rules use creation time only after local exclusions.
const (
	allPriority = iota
	exclusionPriority
	collectionPriority
	productPriority
)

func newestWins(priority int) bool {
	return priority == collectionPriority || priority == exclusionPriority
}

// Category matches and unresolved memberships must use the same tie-breaker.
func (m productRuleMatch) outranks(other productRuleMatch) bool {
	return m.priority > other.priority || (m.priority == other.priority && newestWins(m.priority) &&
		(m.createdAtMs > other.createdAtMs || (m.createdAtMs == other.createdAtMs && m.campaignID > other.campaignID)))
}

// Never let an edit or a different node order change the selected campaign.
func (m productRuleMatch) include(rule discountRule) productRuleMatch {
	p := scopePriority(rule.Scope)
	candidate := productRuleMatch{priority: p, count: 1, campaignID: rule.CampaignID, createdAtMs: rule.CreatedAtMs}
	if m.count == 0 || candidate.outranks(m) {
		return candidate
	}
	if p == m.priority && (!newestWins(p) || (m.createdAtMs == rule.CreatedAtMs && m.campaignID == rule.CampaignID)) {
		m.count++
	}
	return m
}

func (m productRuleMatch) owns(rule discountRule) bool {
	return m.count == 1 && m.priority == scopePriority(rule.Scope) && m.campaignID == rule.CampaignID &&
		(!newestWins(m.priority) || m.createdAtMs == rule.CreatedAtMs)
}

func EvaluateDiscounts(req *module.ProductDiscountCustomizationFunctionRequest) module.ProductDiscountCustomizationFunctionResponse {
	return evaluateDiscounts(req, func(string) {})
}

// EvaluateDiscountsWithTrace emits progress messages without coupling the
// evaluator to the WASM runtime, so normal Go tests remain executable.
func EvaluateDiscountsWithTrace(req *module.ProductDiscountCustomizationFunctionRequest, trace func(string)) module.ProductDiscountCustomizationFunctionResponse {
	if trace == nil {
		trace = func(string) {}
	}
	return evaluateDiscounts(req, trace)
}

func evaluateDiscounts(req *module.ProductDiscountCustomizationFunctionRequest, trace func(string)) module.ProductDiscountCustomizationFunctionResponse {
	result := module.ProductDiscountCustomizationFunctionResponse{Discounts: []*module.ProductDiscount{}}
	trace("quantity-breaks: evaluate start")
	if req == nil || req.Cart == nil || len(req.DiscountNodes) == 0 {
		trace("quantity-breaks: evaluate empty input")
		return result
	}
	var candidates []candidate
	validNodes := make([]ruleNode, 0, len(req.DiscountNodes))
	for _, node := range req.DiscountNodes {
		trace("quantity-breaks: evaluate parse node")
		if node == nil || node.PriceRuleId == nil || *node.PriceRuleId == "" {
			continue
		}
		rule, ok := ruleFromNode(node)
		if !ok {
			trace("quantity-breaks: evaluate skipped invalid rule")
			continue
		}
		validNodes = append(validNodes, ruleNode{node, rule})
	}
	trace("quantity-breaks: evaluate parsed nodes")
	productMatches := map[string]productRuleMatch{}
	missingMembership := map[string]productRuleMatch{}
	// Each line carries the same classification input across all rule nodes.
	memberships := make([]map[string]bool, len(req.Cart.Lines))
	for _, entry := range validNodes {
		seen := map[string]bool{}
		for index, line := range req.Cart.Lines {
			if line == nil || line.Merchandise == nil || line.Merchandise.ProductVariant == nil || line.Merchandise.ProductVariant.Product == nil || line.Merchandise.ProductVariant.Product.Id == nil {
				continue
			}
			product := line.Merchandise.ProductVariant.Product
			id := *product.Id
			scope := entry.rule.Scope
			matched := false
			if scope.Kind == "collections" {
				if scope.excludes(id) {
					continue
				}
				if memberships[index] == nil {
					memberships[index] = indexMemberships(product.InCollections)
				}
				var complete bool
				matched, complete = collectionDecision(scope.CollectionIDs, memberships[index])
				if !complete {
					if len(missingMembership) == 0 {
						trace("quantity-breaks: collection membership missing; check Function input variables")
					}
					missingMembership[id] = missingMembership[id].include(entry.rule)
				}
			} else {
				matched = appliesToProduct(scope, id, product.InCollections)
			}
			if !seen[id] && matched {
				seen[id] = true
				productMatches[id] = productMatches[id].include(entry.rule)
			}
		}
	}
	// Missing category data must not silently grant a lower-priority price.
	for id, unknown := range missingMembership {
		if unknown.outranks(productMatches[id]) {
			delete(productMatches, id)
		}
	}
	legacyReq := mainRequest(req)
	trace("quantity-breaks: evaluate matched products")
	for _, entry := range validNodes {
		trace("quantity-breaks: evaluate apply rule")
		if entry.rule.SchemaVersion == 2 {
			continue
		}
		ruleCandidate, valid := applyRule(entry.rule, entry.node, legacyReq, productMatches)
		if !valid {
			trace("quantity-breaks: evaluate invalid candidate")
			return result
		}
		if len(ruleCandidate.discounts) > 0 {
			candidates = append(candidates, ruleCandidate)
		}
	}
	v2 := evaluateOffersV2(req, validNodes, productMatches)
	candidates = append(candidates, compatibleV2(candidates, v2)...)
	trace("quantity-breaks: evaluate collected candidates")
	for _, entry := range candidates {
		result.Discounts = append(result.Discounts, entry.discounts...)
	}
	trace("quantity-breaks: evaluate complete")
	return result
}

func ruleFromNode(node *module.DiscountNode) (discountRule, bool) {
	for _, field := range node.Metafields {
		if field == nil || field.Namespace == nil || *field.Namespace != "sale" || field.Key != "quantity_breaks" {
			continue
		}
		var rule discountRule
		if easyjson.Unmarshal([]byte(field.Value), &rule) != nil || !validRule(rule) || rule.SchemaVersion == 2 && (!uniqueJSON([]byte(field.Value), 0) || !validOffers(rule)) {
			return discountRule{}, false
		}
		return rule, true
	}
	return discountRule{}, false
}

func validRule(rule discountRule) bool {
	if (rule.SchemaVersion != 1 && rule.SchemaVersion != 2) || rule.CampaignID == "" || len(rule.Tiers) == 0 || len(rule.StoreCurrencyCode) != 3 || rule.StoreCurrencyDecimals < 0 || rule.StoreCurrencyDecimals > 3 {
		return false
	}
	if rule.Scope.Kind != "all" && rule.Scope.Kind != "products" && rule.Scope.Kind != "collections" {
		return false
	}
	if rule.Scope.Kind == "products" && len(rule.Scope.ProductIDs) == 0 || rule.Scope.Kind == "collections" && len(rule.Scope.CollectionIDs) == 0 {
		return false
	}
	seen := map[int64]bool{}
	for _, tier := range rule.Tiers {
		if tier.TierID == "" || tier.Quantity < 1 || seen[tier.Quantity] {
			return false
		}
		seen[tier.Quantity] = true
		switch tier.DiscountType {
		case "none":
			if tier.DiscountValue != nil {
				return false
			}
		case "percentage":
			if tier.DiscountValue == nil || *tier.DiscountValue < 0 || *tier.DiscountValue > 10000 {
				return false
			}
		case "fixed_amount", "fixed_price", "bundle_fixed_amount", "bundle_fixed_price":
			if tier.DiscountValue == nil || *tier.DiscountValue < 0 {
				return false
			}
		default:
			return false
		}
		for _, override := range tier.MarketOverrides {
			if override.Mode != "auto_convert" && override.Mode != "specified_amount" {
				return false
			}
			if override.Mode == "specified_amount" && (tier.DiscountType != "fixed_amount" && tier.DiscountType != "fixed_price" && tier.DiscountType != "bundle_fixed_amount" && tier.DiscountType != "bundle_fixed_price" || override.AmountMinor == nil || *override.AmountMinor < 0 || len(override.CurrencyCode) != 3 || override.CurrencyDecimals == nil || *override.CurrencyDecimals < 0 || *override.CurrencyDecimals > 3) {
				return false
			}
		}
	}
	return true
}

func (scope ruleScope) excludes(productID string) bool {
	for _, excluded := range scope.ExcludedProductIDs {
		if excluded == productID {
			return true
		}
	}
	return false
}

func indexMemberships(memberships []*module.CollectionMembership) map[string]bool {
	known := make(map[string]bool, len(memberships))
	for _, m := range memberships {
		if m != nil && m.CollectionId != nil && m.IsMember != nil {
			known[*m.CollectionId] = known[*m.CollectionId] || *m.IsMember
		}
	}
	return known
}

// A single positive membership suffices. Falling through to global
// pricing requires an explicit negative for every relevant collection.
func collectionDecision(ids []string, known map[string]bool) (matches, complete bool) {
	complete = true
	for _, id := range ids {
		member, present := known[id]
		if member {
			return true, true
		}
		if !present {
			complete = false
		}
	}
	return false, complete
}

func appliesToProduct(scope ruleScope, productID string, memberships []*module.CollectionMembership) bool {
	if productID == "" || scope.excludes(productID) {
		return false
	}
	if scope.Kind == "all" {
		return true
	}
	if scope.Kind == "collections" {
		for _, membership := range memberships {
			if membership == nil || membership.CollectionId == nil || membership.IsMember == nil || !*membership.IsMember {
				continue
			}
			for _, id := range scope.CollectionIDs {
				if id == *membership.CollectionId {
					return true
				}
			}
		}
		return false
	}
	for _, id := range scope.ProductIDs {
		if id == productID {
			return true
		}
	}
	return false
}

func scopePriority(scope ruleScope) int {
	if scope.Kind == "products" {
		return productPriority
	}
	if scope.Kind == "collections" {
		return collectionPriority
	}
	if len(scope.ExcludedProductIDs) > 0 {
		return exclusionPriority
	}
	return allPriority
}

func applyRule(rule discountRule, node *module.DiscountNode, req *module.ProductDiscountCustomizationFunctionRequest, productMatches map[string]productRuleMatch) (candidate, bool) {
	groups := map[string][]*module.CartLineInput{}
	quantities := map[string]int64{}
	for _, line := range req.Cart.Lines {
		if line == nil || line.Id == nil || line.Quantity == nil || *line.Quantity <= 0 || line.Merchandise == nil || line.Merchandise.ProductVariant == nil || line.Merchandise.ProductVariant.Product == nil || line.Merchandise.ProductVariant.Product.Id == nil {
			continue
		}
		id := *line.Merchandise.ProductVariant.Product.Id
		match := productMatches[id]
		if !match.owns(rule) || !appliesToProduct(rule.Scope, id, line.Merchandise.ProductVariant.Product.InCollections) {
			continue
		}
		if quantities[id] > math.MaxInt64-*line.Quantity {
			return candidate{}, false
		}
		quantities[id] += *line.Quantity
		groups[id] = append(groups[id], line)
	}
	perItemTargets := map[outputBucketKey][]*module.ProductDiscountTarget{}
	discounts := []*module.ProductDiscount{}
	marketID := ""
	if req.Localization != nil && req.Localization.MarketId != nil {
		marketID = *req.Localization.MarketId
	}
	for productID, lines := range groups {
		var selected *discountTier
		for index := range rule.Tiers {
			tier := &rule.Tiers[index]
			if tier.Quantity <= quantities[productID] && (selected == nil || tier.Quantity > selected.Quantity) {
				selected = tier
			}
		}
		if selected == nil || selected.DiscountType == "none" {
			continue
		}
		override := selected.MarketOverrides[marketID]
		currentMode := "shop"
		if override.Mode == "specified_amount" {
			currentMode = "presentment"
		}
		decimals := rule.StoreCurrencyDecimals
		currency := rule.StoreCurrencyCode
		amount := selected.DiscountValue
		if currentMode == "presentment" {
			decimals = *override.CurrencyDecimals
			currency = override.CurrencyCode
			amount = override.AmountMinor
		}
		groupTargets := []*module.ProductDiscountTarget{}
		groupSubtotal := int64(0)
		bundleDiscount := selected.DiscountType == "bundle_fixed_amount" || selected.DiscountType == "bundle_fixed_price"
		for _, line := range lines {
			variant := line.Merchandise.ProductVariant
			if variant.PriceSet == nil {
				if bundleDiscount {
					return candidate{}, false
				}
				continue
			}
			price := variant.PriceSet.ShopMoney
			if currentMode == "presentment" {
				price = variant.PriceSet.PresentmentMoney
			}
			if price == nil || price.CurrencyCode != currency {
				return candidate{}, false
			}
			priceMinor, ok := parseMinor(price.Amount, decimals)
			if !ok {
				return candidate{}, false
			}
			if priceMinor > math.MaxInt64 / *line.Quantity {
				return candidate{}, false
			}
			lineSubtotal := priceMinor * *line.Quantity
			if groupSubtotal > math.MaxInt64-lineSubtotal {
				return candidate{}, false
			}
			groupSubtotal += lineSubtotal
			if bundleDiscount {
				groupTargets = append(groupTargets, &module.ProductDiscountTarget{CartLine: &module.CartLineTarget{Id: line.Id, Quantity: line.Quantity}})
				continue
			}
			discountMinor := int64(0)
			switch selected.DiscountType {
			case "percentage":
				discountMinor = (priceMinor/10000)*(*amount) + ((priceMinor%10000)*(*amount)+5000)/10000
			case "fixed_amount":
				discountMinor = *amount
			case "fixed_price":
				discountMinor = priceMinor - *amount
			}
			if discountMinor > priceMinor {
				discountMinor = priceMinor
			}
			if discountMinor <= 0 {
				continue
			}
			formatted := formatMinor(discountMinor, decimals)
			perItem := true
			value := &module.ProductDiscountValue{}
			if currentMode == "presentment" {
				value.PresentmentFixedAmount = &module.PresentmentFixedAmount{Amount: &formatted, Currency: &currency, AppliesToEachItem: &perItem}
			} else {
				value.FixedAmount = &module.ProductDiscountFixedAmount{Amount: &formatted, AppliesToEachItem: &perItem}
			}
			key := outputBucketKey{mode: currentMode, currency: currency, decimals: decimals, perItem: perItem}
			perItemTargets[key] = append(perItemTargets[key], &module.ProductDiscountTarget{CartLine: &module.CartLineTarget{Id: line.Id, Quantity: line.Quantity}, Value: value})
		}
		if bundleDiscount {
			if len(groupTargets) == 0 {
				continue
			}
			discountMinor := *amount
			if selected.DiscountType == "bundle_fixed_price" {
				discountMinor = groupSubtotal - *amount
			}
			if discountMinor > groupSubtotal {
				discountMinor = groupSubtotal
			}
			if discountMinor <= 0 {
				continue
			}
			formatted := formatMinor(discountMinor, decimals)
			perItem := false
			value := &module.ProductDiscountValue{}
			if currentMode == "presentment" {
				value.PresentmentFixedAmount = &module.PresentmentFixedAmount{Amount: &formatted, Currency: &currency, AppliesToEachItem: &perItem}
			} else {
				value.FixedAmount = &module.ProductDiscountFixedAmount{Amount: &formatted, AppliesToEachItem: &perItem}
			}
			discounts = append(discounts, &module.ProductDiscount{PriceRuleId: node.PriceRuleId, Targets: groupTargets, Value: value})
		}
	}
	for _, targets := range perItemTargets {
		if len(targets) > 0 {
			discounts = append(discounts, &module.ProductDiscount{PriceRuleId: node.PriceRuleId, Targets: targets})
		}
	}
	if len(discounts) == 0 {
		return candidate{}, true
	}
	return candidate{discounts: discounts}, true
}

func parseMinor(amount string, decimals int) (int64, bool) {
	if decimals < 0 || decimals > 3 || amount == "" || strings.HasPrefix(amount, "-") {
		return 0, false
	}
	parts := strings.Split(amount, ".")
	if len(parts) > 2 || len(parts[0]) == 0 {
		return 0, false
	}
	whole, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil || whole < 0 {
		return 0, false
	}
	frac := ""
	if len(parts) == 2 {
		frac = parts[1]
	}
	if len(frac) > decimals || len(parts) == 2 && len(frac) == 0 {
		return 0, false
	}
	for len(frac) < decimals {
		frac += "0"
	}
	scale := int64(1)
	for i := 0; i < decimals; i++ {
		scale *= 10
	}
	if whole > math.MaxInt64/scale {
		return 0, false
	}
	fraction := int64(0)
	if frac != "" {
		fraction, err = strconv.ParseInt(frac, 10, 64)
		if err != nil {
			return 0, false
		}
	}
	if whole*scale > math.MaxInt64-fraction {
		return 0, false
	}
	return whole*scale + fraction, true
}

func formatMinor(amount int64, decimals int) string {
	if decimals == 0 {
		return strconv.FormatInt(amount, 10)
	}
	scale := int64(1)
	for i := 0; i < decimals; i++ {
		scale *= 10
	}
	fraction := strconv.FormatInt(amount%scale, 10)
	for len(fraction) < decimals {
		fraction = "0" + fraction
	}
	return strconv.FormatInt(amount/scale, 10) + "." + fraction
}
