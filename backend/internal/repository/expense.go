package repository

import (
	"context"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type ExpenseRepository struct{ db DBTX }

func NewExpenseRepository(db DBTX) *ExpenseRepository { return &ExpenseRepository{db: db} }

const expenseCols = "id, category, amount, spent_on::text, notes, created_at"

func scanExpense(row interface{ Scan(...any) error }) (model.Expense, error) {
	var e model.Expense
	err := row.Scan(&e.ID, &e.Category, &e.Amount, &e.SpentOn, &e.Notes, &e.CreatedAt)
	return e, mapErr(err)
}

func (r *ExpenseRepository) Create(ctx context.Context, e model.Expense, userID int64) (model.Expense, error) {
	return scanExpense(r.db.QueryRow(ctx,
		`INSERT INTO expenses (category, amount, spent_on, notes, created_by, shop_id)
		 VALUES ($1, $2, $3::text::date, $4, $5, $6) RETURNING `+expenseCols,
		e.Category, e.Amount, e.SpentOn, e.Notes, userID, shopID(ctx)))
}

func (r *ExpenseRepository) Delete(ctx context.Context, id int64) error {
	tag, err := r.db.Exec(ctx, `DELETE FROM expenses WHERE id = $1 AND shop_id = $2`, id, shopID(ctx))
	if err != nil {
		return mapErr(err)
	}
	if tag.RowsAffected() == 0 {
		return model.ErrNotFound
	}
	return nil
}

// expenseRange matches the shop ($3) and spent_on against [from, to), both midnights in Tehran; nil = open.
const expenseRange = `($1::timestamptz IS NULL OR spent_on >= ($1::timestamptz AT TIME ZONE 'Asia/Tehran')::date)
	AND ($2::timestamptz IS NULL OR spent_on < ($2::timestamptz AT TIME ZONE 'Asia/Tehran')::date) AND shop_id = $3`

// List returns expenses of the period, newest first.
func (r *ExpenseRepository) List(ctx context.Context, from, to *time.Time, p model.Page) ([]model.Expense, int, error) {
	limit, offset := clampPage(p)
	var total int
	if err := r.db.QueryRow(ctx, `SELECT count(*) FROM expenses WHERE `+expenseRange, from, to, shopID(ctx)).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT `+expenseCols+` FROM expenses WHERE `+expenseRange+` ORDER BY spent_on DESC, id DESC LIMIT $4 OFFSET $5`,
		from, to, shopID(ctx), limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []model.Expense{}
	for rows.Next() {
		e, err := scanExpense(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, e)
	}
	return out, total, rows.Err()
}
