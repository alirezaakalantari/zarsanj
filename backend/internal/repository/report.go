package repository

import (
	"context"
	"time"
)

type ReportRepository struct{ db DBTX }

func NewReportRepository(db DBTX) *ReportRepository { return &ReportRepository{db: db} }

// SalesRow is one period of the sales report. Returns are subtracted in Net.
type SalesRow struct {
	Period       time.Time `json:"period"`
	InvoiceCount int64     `json:"invoice_count"`
	SalesTotal   int64     `json:"sales_total"`
	ReturnsTotal int64     `json:"returns_total"`
	NetTotal     int64     `json:"net_total"`
}

// Sales groups sales and returns by "day" or "month" (anything else is treated as day).
// Range is [from, to).
func (r *ReportRepository) Sales(ctx context.Context, from, to time.Time, group string) ([]SalesRow, error) {
	unit := "day"
	if group == "month" {
		unit = "month"
	}
	rows, err := r.db.Query(ctx,
		`SELECT date_trunc($3, created_at, 'Asia/Tehran') AS period, count(*),
		        COALESCE(SUM(total) FILTER (WHERE kind = 'sale'), 0),
		        COALESCE(SUM(total) FILTER (WHERE kind = 'sale_return'), 0)
		 FROM invoices WHERE kind IN ('sale', 'sale_return') AND created_at >= $1 AND created_at < $2 AND shop_id = $4
		 GROUP BY period ORDER BY period`, from, to, unit, shopID(ctx))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SalesRow{}
	for rows.Next() {
		var s SalesRow
		if err := rows.Scan(&s.Period, &s.InvoiceCount, &s.SalesTotal, &s.ReturnsTotal); err != nil {
			return nil, err
		}
		s.NetTotal = s.SalesTotal - s.ReturnsTotal
		out = append(out, s)
	}
	return out, rows.Err()
}

// ProfitLoss summarizes margin over [from, to). Wage and profit are what the shop
// earns on top of the gold value; returns are subtracted. NetProfit also subtracts the
// running costs of the shop.
type ProfitLoss struct {
	SalesGold      int64 `json:"sales_gold"`
	ReturnsGold    int64 `json:"returns_gold"`
	WageIncome     int64 `json:"wage_income"`
	ProfitIncome   int64 `json:"profit_income"`
	PurchasesTotal int64 `json:"purchases_total"`
	VATCollected   int64 `json:"vat_collected"`
	NetMargin      int64 `json:"net_margin"` // wage_income + profit_income
	ExpensesTotal  int64 `json:"expenses_total"`
	NetProfit      int64 `json:"net_profit"` // net_margin - expenses_total
}

func (r *ReportRepository) ProfitLoss(ctx context.Context, from, to time.Time) (ProfitLoss, error) {
	var p ProfitLoss
	err := r.db.QueryRow(ctx,
		`SELECT
		   COALESCE(SUM(gold_amount) FILTER (WHERE kind = 'sale'), 0),
		   COALESCE(SUM(gold_amount) FILTER (WHERE kind = 'sale_return'), 0),
		   COALESCE(SUM(wage_amount)   FILTER (WHERE kind = 'sale'), 0) - COALESCE(SUM(wage_amount)   FILTER (WHERE kind = 'sale_return'), 0),
		   COALESCE(SUM(profit_amount) FILTER (WHERE kind = 'sale'), 0) - COALESCE(SUM(profit_amount) FILTER (WHERE kind = 'sale_return'), 0),
		   COALESCE(SUM(total) FILTER (WHERE kind = 'purchase'), 0),
		   COALESCE(SUM(vat_amount) FILTER (WHERE kind = 'sale'), 0) - COALESCE(SUM(vat_amount) FILTER (WHERE kind = 'sale_return'), 0)
		 FROM invoices WHERE created_at >= $1 AND created_at < $2 AND shop_id = $3`, from, to, shopID(ctx)).
		Scan(&p.SalesGold, &p.ReturnsGold, &p.WageIncome, &p.ProfitIncome, &p.PurchasesTotal, &p.VATCollected)
	if err != nil {
		return p, err
	}
	err = r.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE `+expenseRange, from, to, shopID(ctx)).Scan(&p.ExpensesTotal)
	p.NetMargin = p.WageIncome + p.ProfitIncome
	p.NetProfit = p.NetMargin - p.ExpensesTotal
	return p, err
}

// KaratStock is stock grouped by karat.
type KaratStock struct {
	Karat    int   `json:"karat"`
	WeightMg int64 `json:"weight_mg"`
	Quantity int64 `json:"quantity"`
}

func (r *ReportRepository) InventoryByKarat(ctx context.Context) ([]KaratStock, error) {
	rows, err := r.db.Query(ctx,
		`SELECT i.karat,
		        SUM(CASE m.direction WHEN 'in' THEN m.weight_mg ELSE -m.weight_mg END),
		        SUM(CASE m.direction WHEN 'in' THEN m.quantity ELSE -m.quantity END)
		 FROM inventory_movements m JOIN items i ON i.id = m.item_id WHERE m.shop_id = $1
		 GROUP BY i.karat HAVING SUM(CASE m.direction WHEN 'in' THEN m.weight_mg ELSE -m.weight_mg END) <> 0
		 ORDER BY i.karat`, shopID(ctx))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []KaratStock{}
	for rows.Next() {
		var k KaratStock
		if err := rows.Scan(&k.Karat, &k.WeightMg, &k.Quantity); err != nil {
			return nil, err
		}
		out = append(out, k)
	}
	return out, rows.Err()
}
