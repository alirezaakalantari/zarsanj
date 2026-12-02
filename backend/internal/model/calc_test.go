package model

import "testing"

func TestMulDiv(t *testing.T) {
	cases := []struct{ a, b, c, want int64 }{
		{10, 3, 4, 8}, // 7.5 rounds up
		{7, 1, 2, 4},  // 3.5 rounds up
		{0, 5, 3, 0},  // zero
		{5_000_000_000, 5_000_000_000, 1000, 25_000_000_000_000_000}, // product overflows int64, result fits
	}
	for _, c := range cases {
		if got := MulDiv(c.a, c.b, c.c); got != c.want {
			t.Errorf("MulDiv(%d,%d,%d) = %d, want %d", c.a, c.b, c.c, got, c.want)
		}
	}
}

func TestKaratPrice(t *testing.T) {
	if got := KaratPrice(18_000_000, 24); got != 24_000_000 {
		t.Errorf("24k = %d", got)
	}
	if got := KaratPrice(18_000_000, 18); got != 18_000_000 {
		t.Errorf("18k = %d", got)
	}
	if got := KaratPrice(18_000_000, 21); got != 21_000_000 {
		t.Errorf("21k = %d", got)
	}
}

func TestCalcLinePercentWage(t *testing.T) {
	item := Item{ID: 1, Karat: 18, WageType: WagePercent, WageValue: 700} // 7%
	// 10 g (10000 mg) at 18,000,000 rials/g = 180,000,000 gold.
	l := CalcLine(InvoiceSale, item, 10_000, 18_000_000, 500, 1000) // 5% profit, 10% VAT
	if l.GoldAmount != 180_000_000 {
		t.Errorf("gold = %d", l.GoldAmount)
	}
	if l.WageAmount != 12_600_000 { // 7% of gold
		t.Errorf("wage = %d", l.WageAmount)
	}
	if l.ProfitAmount != 9_000_000 { // 5% of gold
		t.Errorf("profit = %d", l.ProfitAmount)
	}
	if l.VATAmount != 2_160_000 { // 10% of (wage+profit)
		t.Errorf("vat = %d", l.VATAmount)
	}
	if l.Total != 180_000_000+12_600_000+9_000_000+2_160_000 {
		t.Errorf("total = %d", l.Total)
	}
}

func TestCalcLineFixedWage(t *testing.T) {
	item := Item{ID: 2, Karat: 18, WageType: WageFixedPerGram, WageValue: 500_000}
	l := CalcLine(InvoiceSale, item, 2_500, 18_000_000, 0, 1000) // 2.5 g
	if l.WageAmount != 1_250_000 {
		t.Errorf("wage = %d", l.WageAmount)
	}
	if l.VATAmount != 125_000 {
		t.Errorf("vat = %d", l.VATAmount)
	}
}

func TestCalcLinePurchaseHasGoldOnly(t *testing.T) {
	item := Item{ID: 3, Karat: 18, WageType: WagePercent, WageValue: 700}
	l := CalcLine(InvoicePurchase, item, 10_000, 18_000_000, 500, 1000)
	if l.WageAmount != 0 || l.ProfitAmount != 0 || l.VATAmount != 0 || l.Total != l.GoldAmount {
		t.Errorf("purchase line = %+v", l)
	}
}

func TestLedgerSign(t *testing.T) {
	if LedgerSign(InvoiceSale) != 1 || LedgerSign(PayPay) != 1 {
		t.Error("sale and pay must raise customer debt")
	}
	if LedgerSign(InvoicePurchase) != -1 || LedgerSign(InvoiceSaleReturn) != -1 || LedgerSign(PayReceive) != -1 {
		t.Error("purchase, return and receive must lower customer debt")
	}
}
