package repository

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type CustomerRepository struct{ db DBTX }

func NewCustomerRepository(db DBTX) *CustomerRepository { return &CustomerRepository{db: db} }

const customerCols = "id, name, mobile, national_id, address, notes, kind, created_at, updated_at"

func scanCustomer(row interface{ Scan(...any) error }) (model.Customer, error) {
	var c model.Customer
	err := row.Scan(&c.ID, &c.Name, &c.Mobile, &c.NationalID, &c.Address, &c.Notes, &c.Kind, &c.CreatedAt, &c.UpdatedAt)
	return c, mapErr(err)
}

func (r *CustomerRepository) Create(ctx context.Context, c model.Customer) (model.Customer, error) {
	return scanCustomer(r.db.QueryRow(ctx,
		`INSERT INTO customers (name, mobile, national_id, address, notes, kind)
		 VALUES ($1, $2, $3, $4, $5, $6) RETURNING `+customerCols,
		c.Name, c.Mobile, c.NationalID, c.Address, c.Notes, c.Kind))
}

func (r *CustomerRepository) Get(ctx context.Context, id int64) (model.Customer, error) {
	return scanCustomer(r.db.QueryRow(ctx, `SELECT `+customerCols+` FROM customers WHERE id = $1`, id))
}

func (r *CustomerRepository) Update(ctx context.Context, c model.Customer) (model.Customer, error) {
	return scanCustomer(r.db.QueryRow(ctx,
		`UPDATE customers SET name=$2, mobile=$3, national_id=$4, address=$5, notes=$6, kind=$7
		 WHERE id=$1 RETURNING `+customerCols,
		c.ID, c.Name, c.Mobile, c.NationalID, c.Address, c.Notes, c.Kind))
}

// Delete fails with ErrConflict while invoices or payments reference the customer.
func (r *CustomerRepository) Delete(ctx context.Context, id int64) error {
	tag, err := r.db.Exec(ctx, `DELETE FROM customers WHERE id = $1`, id)
	if err != nil {
		return mapErr(err)
	}
	if tag.RowsAffected() == 0 {
		return model.ErrNotFound
	}
	return nil
}

// List filters by name/mobile substring and kind ("" = any), newest first.
func (r *CustomerRepository) List(ctx context.Context, search, kind string, p model.Page) ([]model.Customer, int, error) {
	limit, offset := clampPage(p)
	pat := likePattern(search)
	var total int
	const where = `WHERE ($1 = '' OR name ILIKE $2 OR mobile ILIKE $2) AND ($3 = '' OR kind = $3)`
	if err := r.db.QueryRow(ctx, `SELECT count(*) FROM customers `+where, search, pat, kind).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT `+customerCols+` FROM customers `+where+` ORDER BY id DESC LIMIT $4 OFFSET $5`,
		search, pat, kind, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []model.Customer{}
	for rows.Next() {
		c, err := scanCustomer(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, c)
	}
	return out, total, rows.Err()
}
