package repository

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type LedgerRepository struct{ db DBTX }

func NewLedgerRepository(db DBTX) *LedgerRepository { return &LedgerRepository{db: db} }

// Entries returns every invoice and payment of a customer, oldest first, with the
// signed amount and the running balance filled in. A bounced cheque stays in the history
// and gets a second row that cancels it. An opening balance is always the first row.
func (r *LedgerRepository) Entries(ctx context.Context, customerID int64) ([]model.LedgerEntry, error) {
	rows, err := r.db.Query(ctx,
		`SELECT date, type, ref_id, description, amount FROM (
		   SELECT created_at AS date, kind AS type, id AS ref_id, 'invoice ' || number AS description,
		          CASE kind WHEN 'sale' THEN total ELSE -total END AS amount
		   FROM invoices WHERE customer_id = $1 AND shop_id = $2
		   UNION ALL
		   SELECT paid_at, direction, id, method,
		          CASE direction WHEN 'pay' THEN amount ELSE -amount END
		   FROM payments WHERE customer_id = $1 AND shop_id = $2
		   UNION ALL
		   SELECT cheque_settled_at, 'cheque_bounced', id, method,
		          CASE direction WHEN 'pay' THEN -amount ELSE amount END
		   FROM payments WHERE customer_id = $1 AND shop_id = $2 AND cheque_status = 'bounced'
		   UNION ALL
		   SELECT created_at, 'opening', id, '', opening_balance
		   FROM customers WHERE id = $1 AND shop_id = $2 AND opening_balance <> 0
		 ) t ORDER BY type <> 'opening', date, type, ref_id`, customerID, shopID(ctx))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.LedgerEntry{}
	var bal int64
	for rows.Next() {
		var e model.LedgerEntry
		if err := rows.Scan(&e.Date, &e.Type, &e.RefID, &e.Description, &e.Amount); err != nil {
			return nil, err
		}
		bal += e.Amount
		e.Balance = bal
		out = append(out, e)
	}
	return out, rows.Err()
}

// Balances returns every customer with a non-zero balance, largest debt first.
func (r *LedgerRepository) Balances(ctx context.Context) ([]model.CustomerBalance, error) {
	rows, err := r.db.Query(ctx,
		`SELECT c.id, c.name, c.mobile, b.balance FROM customers c JOIN (
		   SELECT customer_id, SUM(amount) AS balance FROM (
		     SELECT customer_id, CASE kind WHEN 'sale' THEN total ELSE -total END AS amount FROM invoices WHERE shop_id = $1
		     UNION ALL
		     SELECT customer_id, CASE direction WHEN 'pay' THEN amount ELSE -amount END FROM payments
		     WHERE shop_id = $1 AND cheque_status IS DISTINCT FROM 'bounced'
		     UNION ALL
		     SELECT id, opening_balance FROM customers WHERE shop_id = $1
		   ) t GROUP BY customer_id
		 ) b ON b.customer_id = c.id WHERE b.balance <> 0 ORDER BY b.balance DESC, c.id`, shopID(ctx))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.CustomerBalance{}
	for rows.Next() {
		var b model.CustomerBalance
		if err := rows.Scan(&b.CustomerID, &b.Name, &b.Mobile, &b.BalanceRial); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}
