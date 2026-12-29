package repository

import (
	"context"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type InvoiceRepository struct{ db DBTX }

func NewInvoiceRepository(db DBTX) *InvoiceRepository { return &InvoiceRepository{db: db} }

const invoiceCols = `id, number, kind, customer_id, vat_bps, gold_amount, wage_amount, profit_amount, vat_amount, total, notes, created_at,
	COALESCE((SELECT SUM(amount) FROM payments p WHERE p.invoice_id = invoices.id AND p.cheque_status IS DISTINCT FROM 'bounced'), 0)`

func scanInvoice(row interface{ Scan(...any) error }) (model.Invoice, error) {
	var v model.Invoice
	err := row.Scan(&v.ID, &v.Number, &v.Kind, &v.CustomerID, &v.VATBps, &v.GoldAmount, &v.WageAmount,
		&v.ProfitAmount, &v.VATAmount, &v.Total, &v.Notes, &v.CreatedAt, &v.PaidAmount)
	return v, mapErr(err)
}

// Create inserts the invoice header and its lines. Numbers count up per shop; the
// counter row stays locked until the transaction ends, so there are no gaps or repeats.
func (r *InvoiceRepository) Create(ctx context.Context, v model.Invoice, userID int64) (model.Invoice, error) {
	err := r.db.QueryRow(ctx,
		`WITH n AS (UPDATE shops SET last_invoice_number = last_invoice_number + 1 WHERE id = $11 RETURNING last_invoice_number)
		 INSERT INTO invoices (kind, customer_id, vat_bps, gold_amount, wage_amount, profit_amount, vat_amount, total, notes, created_by, shop_id, number)
		 SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, last_invoice_number FROM n RETURNING id, number, created_at`,
		v.Kind, v.CustomerID, v.VATBps, v.GoldAmount, v.WageAmount, v.ProfitAmount, v.VATAmount, v.Total, v.Notes, userID, shopID(ctx)).
		Scan(&v.ID, &v.Number, &v.CreatedAt)
	if err != nil {
		return v, mapErr(err)
	}
	for i, l := range v.Lines {
		err := r.db.QueryRow(ctx,
			`INSERT INTO invoice_lines (invoice_id, item_id, quantity, weight_mg, karat, unit_price, gold_amount, wage_amount, profit_amount, vat_amount, total)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
			v.ID, l.ItemID, l.Quantity, l.WeightMg, l.Karat, l.UnitPrice, l.GoldAmount, l.WageAmount, l.ProfitAmount, l.VATAmount, l.Total).
			Scan(&v.Lines[i].ID)
		if err != nil {
			return v, mapErr(err)
		}
	}
	return v, nil
}

// Lock takes a row lock on the invoice until the transaction ends, so concurrent
// payments against it are checked one at a time.
func (r *InvoiceRepository) Lock(ctx context.Context, id int64) error {
	var x int64
	return mapErr(r.db.QueryRow(ctx, `SELECT id FROM invoices WHERE id = $1 AND shop_id = $2 FOR UPDATE`, id, shopID(ctx)).Scan(&x))
}

func (r *InvoiceRepository) Get(ctx context.Context, id int64) (model.Invoice, error) {
	v, err := scanInvoice(r.db.QueryRow(ctx, `SELECT `+invoiceCols+` FROM invoices WHERE id = $1 AND shop_id = $2`, id, shopID(ctx)))
	if err != nil {
		return v, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT id, item_id, quantity, weight_mg, karat, unit_price, gold_amount, wage_amount, profit_amount, vat_amount, total
		 FROM invoice_lines WHERE invoice_id = $1 ORDER BY id`, id)
	if err != nil {
		return v, err
	}
	defer rows.Close()
	for rows.Next() {
		var l model.InvoiceLine
		if err := rows.Scan(&l.ID, &l.ItemID, &l.Quantity, &l.WeightMg, &l.Karat, &l.UnitPrice, &l.GoldAmount,
			&l.WageAmount, &l.ProfitAmount, &l.VATAmount, &l.Total); err != nil {
			return v, err
		}
		v.Lines = append(v.Lines, l)
	}
	return v, rows.Err()
}

// Returnable is what a customer bought of an item minus what they already returned.
func (r *InvoiceRepository) Returnable(ctx context.Context, customerID, itemID int64) (weightMg, qty int64, err error) {
	err = r.db.QueryRow(ctx,
		`SELECT COALESCE(SUM(CASE v.kind WHEN 'sale' THEN l.weight_mg ELSE -l.weight_mg END), 0),
		        COALESCE(SUM(CASE v.kind WHEN 'sale' THEN l.quantity ELSE -l.quantity END), 0)
		 FROM invoice_lines l JOIN invoices v ON v.id = l.invoice_id
		 WHERE v.customer_id = $1 AND l.item_id = $2 AND v.shop_id = $3 AND v.kind IN ('sale', 'sale_return')`, customerID, itemID, shopID(ctx)).Scan(&weightMg, &qty)
	return
}

// InvoiceFilter: zero values mean "any". To is exclusive.
type InvoiceFilter struct {
	CustomerID int64
	Kind       string
	From, To   *time.Time
}

func (r *InvoiceRepository) List(ctx context.Context, f InvoiceFilter, p model.Page) ([]model.Invoice, int, error) {
	limit, offset := clampPage(p)
	const where = `WHERE ($1 = 0 OR customer_id = $1) AND ($2 = '' OR kind = $2)
		AND ($3::timestamptz IS NULL OR created_at >= $3) AND ($4::timestamptz IS NULL OR created_at < $4) AND shop_id = $5`
	var total int
	if err := r.db.QueryRow(ctx, `SELECT count(*) FROM invoices `+where, f.CustomerID, f.Kind, f.From, f.To, shopID(ctx)).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT `+invoiceCols+` FROM invoices `+where+` ORDER BY id DESC LIMIT $6 OFFSET $7`,
		f.CustomerID, f.Kind, f.From, f.To, shopID(ctx), limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []model.Invoice{}
	for rows.Next() {
		v, err := scanInvoice(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, v)
	}
	return out, total, rows.Err()
}
