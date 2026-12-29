package repository

import (
	"context"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type PriceRepository struct{ db DBTX }

func NewPriceRepository(db DBTX) *PriceRepository { return &PriceRepository{db: db} }

func (r *PriceRepository) Create(ctx context.Context, price18 int64, source string, userID int64) (model.GoldPrice, error) {
	var p model.GoldPrice
	err := r.db.QueryRow(ctx,
		`INSERT INTO gold_prices (price18_per_gram, source, created_by, shop_id) VALUES ($1, $2, $3, $4)
		 RETURNING id, price18_per_gram, source, created_at`, price18, source, userID, shopID(ctx)).
		Scan(&p.ID, &p.Price18PerGram, &p.Source, &p.CreatedAt)
	return p, mapErr(err)
}

// Auto reports whether the shop follows the market price.
func (r *PriceRepository) Auto(ctx context.Context) (bool, error) {
	var on bool
	err := r.db.QueryRow(ctx, `SELECT auto_price FROM shops WHERE id = $1`, shopID(ctx)).Scan(&on)
	return on, mapErr(err)
}

func (r *PriceRepository) SetAuto(ctx context.Context, on bool) error {
	_, err := r.db.Exec(ctx, `UPDATE shops SET auto_price = $2 WHERE id = $1`, shopID(ctx), on)
	return err
}

// UpdateAll records the market price for every shop in automatic mode, not only the one
// in ctx. It adds a row when the price differs from the last one, or none is from today
// (since dayStart).
func (r *PriceRepository) UpdateAll(ctx context.Context, price18 int64, source string, dayStart time.Time) (int64, error) {
	tag, err := r.db.Exec(ctx,
		`INSERT INTO gold_prices (price18_per_gram, source, shop_id)
		 SELECT $1::bigint, $2::text, s.id FROM shops s LEFT JOIN LATERAL (
		   SELECT price18_per_gram, source, created_at FROM gold_prices
		   WHERE shop_id = s.id ORDER BY created_at DESC, id DESC LIMIT 1
		 ) p ON true
		 WHERE s.auto_price AND (p.created_at IS NULL OR p.created_at < $3
		    OR p.price18_per_gram <> $1 OR p.source <> $2)`, price18, source, dayStart)
	return tag.RowsAffected(), err
}

// Latest returns ErrNotFound when no price was ever recorded.
func (r *PriceRepository) Latest(ctx context.Context) (model.GoldPrice, error) {
	var p model.GoldPrice
	err := r.db.QueryRow(ctx,
		`SELECT id, price18_per_gram, source, created_at FROM gold_prices WHERE shop_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`, shopID(ctx)).
		Scan(&p.ID, &p.Price18PerGram, &p.Source, &p.CreatedAt)
	return p, mapErr(err)
}

func (r *PriceRepository) History(ctx context.Context, p model.Page) ([]model.GoldPrice, int, error) {
	limit, offset := clampPage(p)
	var total int
	if err := r.db.QueryRow(ctx, `SELECT count(*) FROM gold_prices WHERE shop_id = $1`, shopID(ctx)).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT id, price18_per_gram, source, created_at FROM gold_prices WHERE shop_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
		shopID(ctx), limit, offset)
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
