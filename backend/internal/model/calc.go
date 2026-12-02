package model

import "math/big"

// MulDiv returns round-half-up(a*b/c) without overflowing int64 on the product.
// Callers pass non-negative a, b and positive c.
func MulDiv(a, b, c int64) int64 {
	p := new(big.Int).Mul(big.NewInt(a), big.NewInt(b))
	p.Mul(p, big.NewInt(2))
	p.Add(p, big.NewInt(c))
	p.Div(p, big.NewInt(2*c))
	return p.Int64()
}

// KaratPrice converts the 18-karat price per gram to another karat.
func KaratPrice(price18 int64, karat int) int64 { return MulDiv(price18, int64(karat), 18) }

// GoldValue is the rial value of weightMg of gold at pricePerGram.
func GoldValue(weightMg, pricePerGram int64) int64 { return MulDiv(weightMg, pricePerGram, 1000) }

// CalcLine fills the amounts of one invoice line. unitPrice is rials per gram of the
// line's karat. Wage, profit and VAT apply to sales and returns only; a purchase is
// priced at gold value alone.
func CalcLine(kind string, item Item, weightMg, unitPrice, profitBps, vatBps int64) InvoiceLine {
	l := InvoiceLine{ItemID: item.ID, Karat: item.Karat, WeightMg: weightMg, UnitPrice: unitPrice}
	l.GoldAmount = GoldValue(weightMg, unitPrice)
	if kind != InvoicePurchase {
		if item.WageType == WageFixedPerGram {
			l.WageAmount = MulDiv(weightMg, item.WageValue, 1000)
		} else {
			l.WageAmount = MulDiv(l.GoldAmount, item.WageValue, 10000)
		}
		l.ProfitAmount = MulDiv(l.GoldAmount, profitBps, 10000)
		l.VATAmount = MulDiv(l.WageAmount+l.ProfitAmount, vatBps, 10000)
	}
	l.Total = l.GoldAmount + l.WageAmount + l.ProfitAmount + l.VATAmount
	return l
}

// LedgerSign is how an invoice kind or payment direction moves the customer
// balance: +1 raises their debt to us, -1 lowers it.
func LedgerSign(kind string) int64 {
	switch kind {
	case InvoiceSale, PayPay:
		return 1
	}
	return -1
}
