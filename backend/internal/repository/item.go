package repository

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type ItemRepository struct{ db DBTX }

func NewItemRepository(db DBTX) *ItemRepository { return &ItemRepository{db: db} }

const itemCols = "id, name, category, karat, weight_mg, wage_type, wage_value, code, created_at, updated_at"

func scanItem(row interface{ Scan(...any) error }) (model.Item, error) {
	var i model.Item
	err := row.Scan(&i.ID, &i.Name, &i.Category, &i.Karat, &i.WeightMg, &i.WageType, &i.WageValue, &i.Code, &i.CreatedAt, &i.UpdatedAt)
	return i, mapErr(err)
}

func (r *ItemRepository) Create(ctx context.Context, i model.Item) (model.Item, error) {
	return scanItem(r.db.QueryRow(ctx,
		`INSERT INTO items (name, category, karat, weight_mg, wage_type, wage_value, code, shop_id)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING `+itemCols,
		i.Name, i.Category, i.Karat, i.WeightMg, i.WageType, i.WageValue, i.Code, shopID(ctx)))
}

func (r *ItemRepository) Get(ctx context.Context, id int64) (model.Item, error) {
	return scanItem(r.db.QueryRow(ctx, `SELECT `+itemCols+` FROM items WHERE id = $1 AND shop_id = $2`, id, shopID(ctx)))
}

// GetForUpdate locks the row until the surrounding transaction ends. Invoices use it
// to serialize stock checks per item.
func (r *ItemRepository) GetForUpdate(ctx context.Context, id int64) (model.Item, error) {
	return scanItem(r.db.QueryRow(ctx, `SELECT `+itemCols+` FROM items WHERE id = $1 AND shop_id = $2 FOR UPDATE`, id, shopID(ctx)))
}

func (r *ItemRepository) Update(ctx context.Context, i model.Item) (model.Item, error) {
	return scanItem(r.db.QueryRow(ctx,
		`UPDATE items SET name=$2, category=$3, karat=$4, weight_mg=$5, wage_type=$6, wage_value=$7, code=$8
		 WHERE id=$1 AND shop_id=$9 RETURNING `+itemCols,
		i.ID, i.Name, i.Category, i.Karat, i.WeightMg, i.WageType, i.WageValue, i.Code, shopID(ctx)))
}

// Delete fails with ErrConflict while movements or invoice lines reference the item.
func (r *ItemRepository) Delete(ctx context.Context, id int64) error {
	tag, err := r.db.Exec(ctx, `DELETE FROM items WHERE id = $1 AND shop_id = $2`, id, shopID(ctx))
	if err != nil {
		return mapErr(err)
	}
	if tag.RowsAffected() == 0 {
		return model.ErrNotFound
	}
	return nil
}

// ItemFilter: zero values mean "any".
type ItemFilter struct {
	Search   string
	Category string
	Karat    int
}

func (r *ItemRepository) List(ctx context.Context, f ItemFilter, p model.Page) ([]model.Item, int, error) {
	limit, offset := clampPage(p)
	pat := likePattern(f.Search)
	const where = `WHERE ($1 = '' OR name ILIKE $2 OR code ILIKE $2) AND ($3 = '' OR category = $3) AND ($4 = 0 OR karat = $4) AND shop_id = $5`
	var total int
	if err := r.db.QueryRow(ctx, `SELECT count(*) FROM items `+where, f.Search, pat, f.Category, f.Karat, shopID(ctx)).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT `+itemCols+` FROM items `+where+` ORDER BY id DESC LIMIT $6 OFFSET $7`,
		f.Search, pat, f.Category, f.Karat, shopID(ctx), limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []model.Item{}
	for rows.Next() {
		i, err := scanItem(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, i)
	}
	return out, total, rows.Err()
}
