package repository

import (
	"context"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type PaymentRepository struct{ db DBTX }

func NewPaymentRepository(db DBTX) *PaymentRepository { return &PaymentRepository{db: db} }

const paymentCols = "id, customer_id, invoice_id, direction, method, amount, weight_mg, karat, paid_at, notes, created_at"

func scanPayment(row interface{ Scan(...any) error }) (model.Payment, error) {
	var p model.Payment
	err := row.Scan(&p.ID, &p.CustomerID, &p.InvoiceID, &p.Direction, &p.Method, &p.Amount, &p.WeightMg, &p.Karat, &p.PaidAt, &p.Notes, &p.CreatedAt)
	return p, mapErr(err)
}

func (r *PaymentRepository) Create(ctx context.Context, p model.Payment, userID int64) (model.Payment, error) {
	return scanPayment(r.db.QueryRow(ctx,
		`INSERT INTO payments (customer_id, invoice_id, direction, method, amount, weight_mg, karat, paid_at, notes, created_by)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING `+paymentCols,
		p.CustomerID, p.InvoiceID, p.Direction, p.Method, p.Amount, p.WeightMg, p.Karat, p.PaidAt, p.Notes, userID))
}

func (r *PaymentRepository) Get(ctx context.Context, id int64) (model.Payment, error) {
	return scanPayment(r.db.QueryRow(ctx, `SELECT `+paymentCols+` FROM payments WHERE id = $1`, id))
}

// PaymentFilter: zero values mean "any". To is exclusive.
type PaymentFilter struct {
	CustomerID, InvoiceID int64
	From, To              *time.Time
}

func (r *PaymentRepository) List(ctx context.Context, f PaymentFilter, p model.Page) ([]model.Payment, int, error) {
	limit, offset := clampPage(p)
	const where = `WHERE ($1 = 0 OR customer_id = $1) AND ($2 = 0 OR invoice_id = $2)
		AND ($3::timestamptz IS NULL OR paid_at >= $3) AND ($4::timestamptz IS NULL OR paid_at < $4)`
	var total int
	if err := r.db.QueryRow(ctx, `SELECT count(*) FROM payments `+where, f.CustomerID, f.InvoiceID, f.From, f.To).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT `+paymentCols+` FROM payments `+where+` ORDER BY id DESC LIMIT $5 OFFSET $6`,
		f.CustomerID, f.InvoiceID, f.From, f.To, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []model.Payment{}
	for rows.Next() {
		p, err := scanPayment(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, p)
	}
	return out, total, rows.Err()
}
