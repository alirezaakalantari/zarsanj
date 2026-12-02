package repository

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type PriceRepository struct{ db DBTX }

func NewPriceRepository(db DBTX) *PriceRepository { return &PriceRepository{db: db} }

func (r *PriceRepository) Create(ctx context.Context, price18 int64, source string, userID int64) (model.GoldPrice, error) {
	var p model.GoldPrice
	err := r.db.QueryRow(ctx,
		`INSERT INTO gold_prices (price18_per_gram, source, created_by) VALUES ($1, $2, $3)
		 RETURNING id, price18_per_gram, source, created_at`, price18, source, userID).
		Scan(&p.ID, &p.Price18PerGram, &p.Source, &p.CreatedAt)
	return p, mapErr(err)
}

// Latest returns ErrNotFound when no price was ever recorded.
func (r *PriceRepository) Latest(ctx context.Context) (model.GoldPrice, error) {
	var p model.GoldPrice
	err := r.db.QueryRow(ctx,
		`SELECT id, price18_per_gram, source, created_at FROM gold_prices ORDER BY created_at DESC, id DESC LIMIT 1`).
		Scan(&p.ID, &p.Price18PerGram, &p.Source, &p.CreatedAt)
	return p, mapErr(err)
}

func (r *PriceRepository) History(ctx context.Context, p model.Page) ([]model.GoldPrice, int, error) {
	limit, offset := clampPage(p)
	var total int
	if err := r.db.QueryRow(ctx, `SELECT count(*) FROM gold_prices`).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT id, price18_per_gram, source, created_at FROM gold_prices ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2`,
		limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []model.GoldPrice{}
	for rows.Next() {
		var g model.GoldPrice
		if err := rows.Scan(&g.ID, &g.Price18PerGram, &g.Source, &g.CreatedAt); err != nil {
			return nil, 0, err
		}
		out = append(out, g)
	}
	return out, total, rows.Err()
}
