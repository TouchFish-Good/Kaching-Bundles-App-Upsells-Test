package discount

import (
	"math"
	"sort"
	"strings"

	"github.com/mailru/easyjson/jlexer"
	"github.com/shoplinedev/function-extensions-template/templates/product-discount-customizations/module"
)

const maxSafeInteger int64 = 9007199254740991

// Detect duplicate JSON keys recursively before accepting v2. Legacy decoding is
// untouched. Depth and size bounds also bound untrusted metafield processing.
func uniqueJSON(data []byte, depth int) bool {
	if depth > 24 || len(data) > 262144 {
		return false
	}
	in := jlexer.Lexer{Data: data}
	if in.IsDelim('{') {
		in.Delim('{')
		seen := map[string]bool{}
		for !in.IsDelim('}') && in.Error() == nil {
			key := in.String()
			in.WantColon()
			if seen[key] {
				return false
			}
			seen[key] = true
			if !uniqueJSON(in.Raw(), depth+1) {
				return false
			}
			in.WantComma()
		}
		in.Delim('}')
	} else if in.IsDelim('[') {
		in.Delim('[')
		for !in.IsDelim(']') && in.Error() == nil {
			if !uniqueJSON(in.Raw(), depth+1) {
				return false
			}
			in.WantComma()
		}
		in.Delim(']')
	} else {
		in.SkipRecursive()
	}
	in.Consumed()
	return in.Error() == nil
}
func safeID(s string) bool { return s != "" && strings.TrimSpace(s) == s }
func validCurrency(s string) bool {
	if len(s) != 3 {
		return false
	}
	for _, c := range s {
		if c < 'A' || c > 'Z' {
			return false
		}
	}
	return true
}
func validOffers(r discountRule) bool {
	if !r.hasCurrencyDecimals || !validCurrency(r.StoreCurrencyCode) {
		return false
	}
	tierIDs := map[string]bool{}
	for _, t := range r.Tiers {
		if tierIDs[t.TierID] || t.Quantity > maxSafeInteger || t.DiscountValue != nil && *t.DiscountValue > maxSafeInteger {
			return false
		}
		tierIDs[t.TierID] = true
	}
	seen := map[string]bool{}
	for kind, m := range map[string]*offerModule{"gift": r.Gifts, "bundle": r.Bundles} {
		if m == nil {
			continue
		}
		if m.Version != 1 || m.Enabled == nil {
			return false
		}
		if !*m.Enabled {
			continue
		}
		if m.QuantityMode != "fixed" || m.QuotaScope != "main_product" || len(m.Items) == 0 {
			return false
		}
		if kind == "gift" && m.SelectionMode != "all_eligible" || kind == "bundle" && m.SelectionMode != "multiple" && m.SelectionMode != "single" {
			return false
		}
		for _, item := range m.Items {
			if !safeID(item.RuleID) || seen[item.RuleID] || !safeID(item.ProductID) || item.DisplayOrder == nil || *item.DisplayOrder < 0 || *item.DisplayOrder > maxSafeInteger || item.Quantity < 1 || item.Quantity > maxSafeInteger || len(item.AllowedVariantIDs) == 0 || item.DiscountValue == nil || *item.DiscountValue < 0 || *item.DiscountValue > maxSafeInteger {
				return false
			}
			seen[item.RuleID] = true
			variants := map[string]bool{}
			for _, v := range item.AllowedVariantIDs {
				if !safeID(v) || variants[v] {
					return false
				}
				variants[v] = true
			}
			if item.DiscountType != "fixed_price" && item.DiscountType != "fixed_amount" && item.DiscountType != "percentage" || item.DiscountType == "percentage" && *item.DiscountValue > 10000 || kind == "gift" && (item.DiscountType != "fixed_price" || *item.DiscountValue != 0) {
				return false
			}
			tr := item.Trigger
			if tr.Type == "quantity" {
				if tr.Quantity < 1 || tr.Quantity > maxSafeInteger || tr.Operator != "gt" && tr.Operator != "gte" && tr.Operator != "eq" || len(tr.TierIDs) != 0 {
					return false
				}
			} else if tr.Type == "tiers" {
				if len(tr.TierIDs) == 0 || tr.Operator != "" || tr.Quantity != 0 {
					return false
				}
				seenTiers := map[string]bool{}
				for _, id := range tr.TierIDs {
					if !tierIDs[id] || seenTiers[id] {
						return false
					}
					seenTiers[id] = true
				}
			} else {
				return false
			}
			for market, o := range item.MarketOverrides {
				if !safeID(market) || o.Mode != "specified_amount" && o.Mode != "auto_convert" {
					return false
				}
				if o.Mode == "specified_amount" && (item.DiscountType == "percentage" || o.AmountMinor == nil || *o.AmountMinor < 0 || *o.AmountMinor > maxSafeInteger || !validCurrency(o.CurrencyCode) || o.CurrencyDecimals == nil || *o.CurrencyDecimals < 0 || *o.CurrencyDecimals > 3 || kind == "gift" && *o.AmountMinor != 0) {
					return false
				}
			}
		}
	}
	return true
}

type lineProtocol struct {
	values              map[string]string
	marked, valid, main bool
}

func protocol(line *module.CartLineInput) lineProtocol {
	p := lineProtocol{values: map[string]string{}, valid: true}
	if line == nil {
		p.valid = false
		return p
	}
	for _, property := range line.Properties {
		if property == nil || property.Name == nil {
			continue
		}
		name := *property.Name
		if !strings.HasPrefix(name, "_qb_") {
			continue
		}
		p.marked = true
		if _, exists := p.values[name]; exists || property.Value == nil {
			p.valid = false
			continue
		}
		p.values[name] = *property.Value
	}
	if !p.marked {
		p.main = true
		return p
	}
	p.valid = p.valid && p.values["_qb_protocol"] == "gift-bundles-v1" && safeID(p.values["_qb_campaign"]) && safeID(p.values["_qb_context"]) && safeID(p.values["_qb_source_product"])
	p.main = p.valid && p.values["_qb_role"] == "main" && p.values["_qb_rule"] == ""
	return p
}
func actualProduct(l *module.CartLineInput) string {
	if l == nil || l.Merchandise == nil || l.Merchandise.ProductVariant == nil || l.Merchandise.ProductVariant.Product == nil || l.Merchandise.ProductVariant.Product.Id == nil {
		return ""
	}
	return *l.Merchandise.ProductVariant.Product.Id
}
func enabled(m *offerModule) bool { return m != nil && m.Enabled != nil && *m.Enabled }

// Protocol segregation does not depend on live campaign metadata: stale gift,
// bundle and malformed marked lines must never become legacy main units.
func mainRequest(req *module.ProductDiscountCustomizationFunctionRequest) *module.ProductDiscountCustomizationFunctionRequest {
	copyReq := *req
	copyCart := *req.Cart
	copyCart.Lines = nil
	for _, line := range req.Cart.Lines {
		p := protocol(line)
		if p.main {
			copyCart.Lines = append(copyCart.Lines, line)
		}
	}
	copyReq.Cart = &copyCart
	return &copyReq
}

type offerMoney struct {
	mode, currency string
	decimals       int
	amount         int64
}

func moneyFor(r discountRule, value *int64, overrides map[string]marketOverride, market string) offerMoney {
	m := offerMoney{mode: "shop", currency: r.StoreCurrencyCode, decimals: r.StoreCurrencyDecimals}
	if value != nil {
		m.amount = *value
	}
	if o := overrides[market]; o.Mode == "specified_amount" {
		m.mode = "presentment"
		m.currency = o.CurrencyCode
		m.decimals = *o.CurrencyDecimals
		m.amount = *o.AmountMinor
	}
	return m
}

// Fixed main tiers choose the bundle's amount source. A stored market amount
// supplements the base amount; it must not override an auto-converted tier.
func bundleMoneyForSource(r discountRule, item offerRule, quantity int64, market string) (offerMoney, bool) {
	var selected *discountTier
	for i := range r.Tiers {
		tier := &r.Tiers[i]
		if tier.Quantity <= quantity && (selected == nil || tier.Quantity > selected.Quantity) {
			selected = tier
		}
	}
	money := moneyFor(r, item.DiscountValue, item.MarketOverrides, market)
	if selected != nil && selected.DiscountType != "none" && selected.DiscountType != "percentage" {
		context := moneyFor(r, selected.DiscountValue, selected.MarketOverrides, market)
		if context.mode == "shop" {
			money = moneyFor(r, item.DiscountValue, nil, market)
		} else {
			override := item.MarketOverrides[market]
			if override.Mode == "specified_amount" && *override.AmountMinor == 0 {
				context.amount = 0
				money = context
			} else if item.DiscountType == "percentage" || *item.DiscountValue == 0 && override.Mode != "specified_amount" {
				context.amount = *item.DiscountValue
				money = context
			} else if override.Mode != "specified_amount" || override.CurrencyCode != context.currency {
				return offerMoney{}, false
			}
		}
	}
	// Neutral reductions are recalculated in the final shared context. Their
	// candidate collection must not depend on an unused presentment price.
	if item.DiscountType == "percentage" || money.amount == 0 {
		money.mode, money.currency, money.decimals = "shop", r.StoreCurrencyCode, r.StoreCurrencyDecimals
	}
	return money, true
}

func priceFor(l *module.CartLineInput, m offerMoney) (int64, bool) {
	if l == nil || l.Merchandise == nil || l.Merchandise.ProductVariant == nil || l.Merchandise.ProductVariant.PriceSet == nil {
		return 0, false
	}
	prices := l.Merchandise.ProductVariant.PriceSet
	p := prices.ShopMoney
	if m.mode == "presentment" {
		p = prices.PresentmentMoney
	}
	if p == nil || p.CurrencyCode != m.currency {
		return 0, false
	}
	// parseMinor preserves the v1 contract; v2 accepts decimal digits only.
	for _, c := range p.Amount {
		if c != '.' && (c < '0' || c > '9') {
			return 0, false
		}
	}
	return parseMinor(p.Amount, m.decimals)
}
func reduction(price, amount int64, typ string, accessory bool) int64 {
	d := amount
	switch typ {
	case "percentage":
		rate := amount
		if accessory {
			rate = 10000 - amount
		}
		d = (price/10000)*rate + ((price%10000)*rate+5000)/10000
		if accessory {
			d = price - d
		}
	case "fixed_price":
		d = price - amount
	}
	if d < 0 {
		return 0
	}
	if d > price {
		return price
	}
	return d
}
func multiply(a, b int64) (int64, bool) {
	if a < 0 || b < 0 || b != 0 && a > math.MaxInt64/b {
		return 0, false
	}
	return a * b, true
}
func lineTotal(l *module.CartLineInput, qty, amount int64, m offerMoney) *module.ProductDiscountTarget {
	text := formatMinor(amount, m.decimals)
	each := false
	q := qty
	value := &module.ProductDiscountValue{}
	if m.mode == "shop" {
		value.FixedAmount = &module.ProductDiscountFixedAmount{Amount: &text, AppliesToEachItem: &each}
	} else {
		currency := m.currency
		value.PresentmentFixedAmount = &module.PresentmentFixedAmount{Amount: &text, Currency: &currency, AppliesToEachItem: &each}
	}
	return &module.ProductDiscountTarget{CartLine: &module.CartLineTarget{Id: l.Id, Quantity: &q}, Value: value}
}
func eligible(item offerRule, tiers []discountTier, qty int64) bool {
	if item.Trigger.Type == "quantity" {
		switch item.Trigger.Operator {
		case "gt":
			return qty > item.Trigger.Quantity
		case "gte":
			return qty >= item.Trigger.Quantity
		case "eq":
			return qty == item.Trigger.Quantity
		}
	}
	var selected *discountTier
	for i := range tiers {
		t := &tiers[i]
		if t.Quantity <= qty && (selected == nil || t.Quantity > selected.Quantity) {
			selected = t
		}
	}
	if selected != nil {
		for _, id := range item.Trigger.TierIDs {
			if id == selected.TierID {
				return true
			}
		}
	}
	return false
}
func ownsProduct(nodes []ruleNode, owner int, l *module.CartLineInput) bool {
	id := actualProduct(l)
	if id == "" {
		return false
	}
	priority := -1
	count := 0
	index := -1
	for i, e := range nodes {
		if !appliesToProduct(e.rule.Scope, id, l.Merchandise.ProductVariant.Product.InCollections) {
			continue
		}
		p := scopePriority(e.rule.Scope)
		if p > priority {
			priority = p
			count = 1
			index = i
		} else if p == priority {
			count++
		}
	}
	return count == 1 && index == owner
}

type offerAllocation struct {
	ruleID    string
	targets   []*module.ProductDiscountTarget
	money     offerMoney
	total     int64
	neutral   bool
	typ       string
	accessory bool
}

func evaluateOffersV2(req *module.ProductDiscountCustomizationFunctionRequest, nodes []ruleNode) []candidate {
	lines := append([]*module.CartLineInput(nil), req.Cart.Lines...)
	sort.SliceStable(lines, func(i, j int) bool {
		a, b := "", ""
		if lines[i] != nil && lines[i].Id != nil {
			a = *lines[i].Id
		}
		if lines[j] != nil && lines[j].Id != nil {
			b = *lines[j].Id
		}
		return a < b
	})
	// Duplicate cart IDs cannot be allocated safely, including across main/accessory.
	ids := map[string]int{}
	for _, l := range lines {
		if l != nil && l.Id != nil {
			ids[*l.Id]++
		}
	}
	market := ""
	if req.Localization != nil && req.Localization.MarketId != nil {
		market = *req.Localization.MarketId
	}
	var out []candidate
	used := map[string]bool{}
	for index, e := range nodes {
		r := e.rule
		if r.SchemaVersion != 2 {
			continue
		}
		groups := map[string][]*module.CartLineInput{}
		quantities := map[string]int64{}
		invalid := false
		for _, l := range lines {
			id := actualProduct(l)
			p := protocol(l)
			if id == "" || !p.main || !ownsProduct(nodes, index, l) {
				continue
			}
			if p.marked && (p.values["_qb_campaign"] != r.CampaignID || p.values["_qb_source_product"] != id) {
				continue
			}
			if l.Id == nil || *l.Id == "" || ids[*l.Id] != 1 || l.Quantity == nil || *l.Quantity <= 0 || *l.Quantity > maxSafeInteger || quantities[id] > maxSafeInteger-*l.Quantity {
				invalid = true
				break
			}
			quantities[id] += *l.Quantity
			groups[id] = append(groups[id], l)
		}
		if invalid {
			continue
		}
		var allocations []offerAllocation
		for _, id := range sortedKeys(groups) {
			qty := quantities[id]
			var selected *discountTier
			for i := range r.Tiers {
				t := &r.Tiers[i]
				if t.Quantity <= qty && (selected == nil || t.Quantity > selected.Quantity) {
					selected = t
				}
			}
			if selected == nil || selected.DiscountType == "none" {
				continue
			}
			money := moneyFor(r, selected.DiscountValue, selected.MarketOverrides, market)
			group := offerAllocation{money: money, neutral: selected.DiscountType == "percentage" || money.amount == 0, typ: selected.DiscountType}
			subtotal := int64(0)
			bundle := selected.DiscountType == "bundle_fixed_amount" || selected.DiscountType == "bundle_fixed_price"
			for _, l := range groups[id] {
				price, ok := priceFor(l, money)
				if !ok {
					invalid = true
					break
				}
				total, ok := multiply(price, *l.Quantity)
				if !ok || subtotal > math.MaxInt64-total {
					invalid = true
					break
				}
				subtotal += total
				if !bundle {
					d, ok := multiply(reduction(price, money.amount, selected.DiscountType, false), *l.Quantity)
					if !ok {
						invalid = true
						break
					}
					if d > 0 {
						group.targets = append(group.targets, lineTotal(l, *l.Quantity, d, money))
					}
				}
			}
			if invalid {
				break
			}
			if bundle {
				remaining := money.amount
				if selected.DiscountType == "bundle_fixed_price" {
					remaining = subtotal - money.amount
				}
				if remaining > subtotal {
					remaining = subtotal
				}
				// Deterministic line-order allocation, capped by each line's subtotal.
				for _, l := range groups[id] {
					if remaining <= 0 {
						break
					}
					price, _ := priceFor(l, money)
					total, _ := multiply(price, *l.Quantity)
					d := remaining
					if d > total {
						d = total
					}
					if d > 0 {
						group.targets = append(group.targets, lineTotal(l, *l.Quantity, d, money))
						remaining -= d
					}
				}
			}
			if len(group.targets) > 0 {
				allocations = append(allocations, group)
			}
		}
		if invalid {
			continue
		}
		for _, m := range []*offerModule{r.Gifts, r.Bundles} {
			if !enabled(m) {
				continue
			}
			items := append([]offerRule(nil), m.Items...)
			sort.Slice(items, func(i, j int) bool {
				if *items[i].DisplayOrder != *items[j].DisplayOrder {
					return *items[i].DisplayOrder < *items[j].DisplayOrder
				}
				return items[i].RuleID < items[j].RuleID
			})
			var options []offerAllocation
			for _, item := range items {
				sources := map[string]bool{}
				sourceMoney := map[string]offerMoney{}
				remainingByMoney := map[string]int64{}
				for productID, quantity := range quantities {
					if productID != item.ProductID && eligible(item, r.Tiers, quantity) {
						sources[productID] = true
						money := moneyFor(r, item.DiscountValue, item.MarketOverrides, market)
						ok := true
						if m == r.Bundles {
							money, ok = bundleMoneyForSource(r, item, quantity, market)
						}
						if ok {
							sourceMoney[productID] = money
						}
					}
				}
				if len(sources) == 0 {
					continue
				}
				perProduct := item.Quantity
				if m == r.Bundles {
					perProduct = 1
				}
				remaining, ok := multiply(perProduct, int64(len(sources)))
				if !ok || remaining > maxSafeInteger {
					invalid = true
					break
				}
				quotaKey := func(money offerMoney) string {
					if item.DiscountType == "percentage" || money.amount == 0 {
						return "neutral"
					}
					return moneyKey(money)
				}
				for _, money := range sourceMoney {
					remainingByMoney[quotaKey(money)] += perProduct
				}
				role := "bundle"
				if m == r.Gifts {
					role = "gift"
				}
				byMoney := map[string]*offerAllocation{}
				for _, l := range lines {
					p := protocol(l)
					if !p.valid || p.main || p.values["_qb_role"] != role || p.values["_qb_campaign"] != r.CampaignID || p.values["_qb_rule"] != item.RuleID || !sources[p.values["_qb_source_product"]] || actualProduct(l) != item.ProductID || l.Id == nil || *l.Id == "" || ids[*l.Id] != 1 || used[*l.Id] || l.Quantity == nil || *l.Quantity <= 0 || *l.Quantity > maxSafeInteger {
						continue
					}
					sku := l.Merchandise.ProductVariant.Sku
					allowed := false
					if sku != nil {
						for _, v := range item.AllowedVariantIDs {
							allowed = allowed || v == *sku
						}
					}
					if !allowed {
						continue
					}
					money, moneyOK := sourceMoney[p.values["_qb_source_product"]]
					if !moneyOK {
						invalid = true
						break
					}
					remaining = remainingByMoney[quotaKey(money)]
					if remaining == 0 {
						continue
					}
					price, ok := priceFor(l, money)
					if !ok {
						continue
					}
					q := *l.Quantity
					if q > remaining {
						q = remaining
					}
					key := quotaKey(money)
					a := byMoney[key]
					if a == nil {
						a = &offerAllocation{ruleID: item.RuleID, money: money, neutral: item.DiscountType == "percentage" || money.amount == 0, typ: item.DiscountType, accessory: true}
						byMoney[key] = a
					}
					d, ok := multiply(reduction(price, money.amount, item.DiscountType, true), q)
					if !ok || a.total > math.MaxInt64-d {
						continue
					}
					remainingByMoney[quotaKey(money)] -= q
					if d == 0 {
						continue
					}
					a.total += d
					a.targets = append(a.targets, lineTotal(l, q, d, money))
				}
				for _, key := range sortedKeys(byMoney) {
					if a := byMoney[key]; len(a.targets) > 0 {
						options = append(options, *a)
					}
				}
			}
			if invalid || !normalizeOfferMoney(options, append(append([]offerAllocation(nil), allocations...), options...), r, lines) || !sameAllocationMoney(options) {
				invalid = true
				break
			}
			// Single limits rule kinds for the entire module; each option already
			// contains all legal source lines under its pooled Product quota.
			if m.SelectionMode == "single" && len(options) > 1 {
				totals := map[string]int64{}
				order := []string{}
				for _, option := range options {
					if _, exists := totals[option.ruleID]; !exists {
						order = append(order, option.ruleID)
					}
					if totals[option.ruleID] > math.MaxInt64-option.total {
						invalid = true
						break
					}
					totals[option.ruleID] += option.total
				}
				if invalid {
					break
				}
				best := order[0]
				for _, id := range order[1:] {
					if totals[id] > totals[best] {
						best = id
					}
				}
				picked := []offerAllocation{}
				for _, option := range options {
					if option.ruleID == best {
						picked = append(picked, option)
					}
				}
				options = picked
			}
			for _, a := range options {
				for _, target := range a.targets {
					used[*target.CartLine.Id] = true
				}
				allocations = append(allocations, a)
			}
		}

		if invalid {
			continue
		}
		// A node cannot mix output money modes, currencies or precision. Conversion
		// authority belongs to SHOPLINE; no rate is invented here.
		if !normalizeOfferMoney(allocations, allocations, r, lines) || !sameAllocationMoney(allocations) {
			continue
		}
		targets := []*module.ProductDiscountTarget{}
		for _, a := range allocations {
			targets = append(targets, a.targets...)
		}
		if len(targets) > 0 {
			out = append(out, candidate{discounts: []*module.ProductDiscount{{PriceRuleId: e.node.PriceRuleId, Targets: targets}}})
		}
	}
	return out
}

// Only monetary allocations that actually earned a discount choose the price
// set. Percentage/free allocations follow that context to keep Function output
// compatible, or retain shop money when no monetary allocation participates.
func normalizeOfferMoney(allocations, participants []offerAllocation, r discountRule, lines []*module.CartLineInput) bool {
	context := offerMoney{mode: "shop", currency: r.StoreCurrencyCode, decimals: r.StoreCurrencyDecimals}
	found := false
	for _, a := range participants {
		if a.neutral || len(a.targets) == 0 {
			continue
		}
		if found && moneyKey(context) != moneyKey(a.money) {
			return false
		}
		context, found = a.money, true
	}
	byID := map[string]*module.CartLineInput{}
	for _, l := range lines {
		if l != nil && l.Id != nil {
			byID[*l.Id] = l
		}
	}
	for i := range allocations {
		a := &allocations[i]
		if !a.neutral {
			continue
		}
		amount := a.money.amount
		a.money = context
		a.money.amount = amount
		targets := []*module.ProductDiscountTarget{}
		a.total = 0
		typ := a.typ
		if typ == "bundle_fixed_price" {
			typ = "fixed_price"
		}
		for _, target := range a.targets {
			line := byID[*target.CartLine.Id]
			price, ok := priceFor(line, a.money)
			if !ok {
				return false
			}
			d, ok := multiply(reduction(price, amount, typ, a.accessory), *target.CartLine.Quantity)
			if !ok || a.total > math.MaxInt64-d {
				return false
			}
			if d > 0 {
				a.total += d
				targets = append(targets, lineTotal(line, *target.CartLine.Quantity, d, a.money))
			}
		}
		a.targets = targets
	}
	return true
}

func sortedKeys[V any](values map[string]V) []string {
	keys := make([]string, 0, len(values))
	for k := range values {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

func moneyKey(m offerMoney) string {
	return m.mode + ":" + m.currency + ":" + string(rune('0'+m.decimals))
}
func sameAllocationMoney(allocations []offerAllocation) bool {
	key := ""
	for _, a := range allocations {
		k := moneyKey(a.money)
		if key != "" && k != key {
			return false
		}
		key = k
	}
	return true
}

// Legacy candidates retain their original independent outputs. V2 candidates
// may join only a single compatible output currency mode.
func compatibleV2(legacy, modern []candidate) []candidate {
	mode := ""
	all := append(append([]candidate(nil), legacy...), modern...)
	for _, c := range all {
		for _, d := range c.discounts {
			for _, t := range d.Targets {
				v := t.Value
				if v == nil {
					v = d.Value
				}
				if v == nil {
					continue
				}
				key := ""
				if v.FixedAmount != nil {
					key = "shop"
				} else if v.PresentmentFixedAmount != nil && v.PresentmentFixedAmount.Currency != nil {
					key = "presentment:" + *v.PresentmentFixedAmount.Currency
				}
				if key == "" || mode != "" && key != mode {
					return nil
				}
				mode = key
			}
		}
	}
	return modern
}
