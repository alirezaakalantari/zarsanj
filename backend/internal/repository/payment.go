package repository

import (
	"context"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type PaymentRepository struct{ db DBTX }

func NewPaymentRepository(db DBTX) *PaymentRepository { return &PaymentRepository{db: db} }

const paymentCols = `id, customer_id, invoice_id, direction, method, amount, weight_mg, karat, paid_at, notes, created_at,
	cheque_number, cheque_bank, to_char(cheque_due_date, 'YYYY-MM-DD'), cheque_status, cheque_settled_at`

func scanPayment(row interface{ Scan(...any) error }) (model.Payment, error) {
	var p model.Payment
	err := row.Scan(&p.ID, &p.CustomerID, &p.InvoiceID, &p.Direction, &p.Method, &p.Amount, &p.WeightMg, &p.Karat, &p.PaidAt, &p.Notes, &p.CreatedAt,
		&p.ChequeNumber, &p.ChequeBank, &p.ChequeDueDate, &p.ChequeStatus, &p.ChequeSettledAt)
	return p, mapErr(err)
}

func (r *PaymentRepository) Create(ctx context.Context, p model.Payment, userID int64) (model.Payment, error) {
	return scanPayment(r.db.QueryRow(ctx,
		`INSERT INTO payments (customer_id, invoice_id, direction, method, amount, weight_mg, karat, paid_at, notes, created_by,
		                       cheque_number, cheque_bank, cheque_due_date, cheque_status, shop_id)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::text::date, $14, $15) RETURNING `+paymentCols,
		p.CustomerID, p.InvoiceID, p.Direction, p.Method, p.Amount, p.WeightMg, p.Karat, p.PaidAt, p.Notes, userID,
		p.ChequeNumber, p.ChequeBank, p.ChequeDueDate, p.ChequeStatus, shopID(ctx)))
}

// SettleCheque moves a pending cheque to its final status. It returns ErrNotFound
// when there is no pending cheque with this id.
func (r *PaymentRepository) SettleCheque(ctx context.Context, id int64, status string) (model.Payment, error) {
	return scanPayment(r.db.QueryRow(ctx,
		`UPDATE payments SET cheque_status = $2, cheque_settled_at = now()
		 WHERE id = $1 AND shop_id = $3 AND cheque_status = 'pending' RETURNING `+paymentCols, id, status, shopID(ctx)))
}

func (r *PaymentRepository) Get(ctx context.Context, id int64) (model.Payment, error) {
	return scanPayment(r.db.QueryRow(ctx, `SELECT `+paymentCols+` FROM payments WHERE id = $1 AND shop_id = $2`, id, shopID(ctx)))
}

// PaymentFilter: zero values mean "any". To is exclusive.
type PaymentFilter struct {
	CustomerID, InvoiceID int64
	From, To              *time.Time
	ChequeStatus          string     // also sorts by due date, earliest first
	ChequeDueTo           *time.Time // exclusive
}

func (r *PaymentRepository) List(ctx context.Context, f PaymentFilter, p model.Page) ([]model.Payment, int, error) {
	limit, offset := clampPage(p)
	const where = `WHERE ($1 = 0 OR customer_id = $1) AND ($2 = 0 OR invoice_id = $2)
		AND ($3::timestamptz IS NULL OR paid_at >= $3) AND ($4::timestamptz IS NULL OR paid_at < $4)
		AND ($5 = '' OR cheque_status = $5) AND ($6::date IS NULL OR cheque_due_date < $6) AND shop_id = $7`
	args := []any{f.CustomerID, f.InvoiceID, f.From, f.To, f.ChequeStatus, f.ChequeDueTo, shopID(ctx)}
	var total int
	if err := r.db.QueryRow(ctx, `SELECT count(*) FROM payments `+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT `+paymentCols+` FROM payments `+where+` ORDER BY CASE WHEN $5 <> '' THEN cheque_due_date END, id DESC LIMIT $8 OFFSET $9`,
		append(args, limit, offset)...)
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
