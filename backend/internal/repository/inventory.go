package repository

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type InventoryRepository struct{ db DBTX }

func NewInventoryRepository(db DBTX) *InventoryRepository { return &InventoryRepository{db: db} }

const movementCols = "id, item_id, direction, weight_mg, quantity, ref_type, ref_id, note, created_at"

func (r *InventoryRepository) AddMovement(ctx context.Context, m model.Movement) (model.Movement, error) {
	err := r.db.QueryRow(ctx,
		`INSERT INTO inventory_movements (item_id, direction, weight_mg, quantity, ref_type, ref_id, note, shop_id)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING `+movementCols,
		m.ItemID, m.Direction, m.WeightMg, m.Quantity, m.RefType, m.RefID, m.Note, shopID(ctx)).
		Scan(&m.ID, &m.ItemID, &m.Direction, &m.WeightMg, &m.Quantity, &m.RefType, &m.RefID, &m.Note, &m.CreatedAt)
	return m, mapErr(err)
}

// StockOf returns the current weight (mg) and quantity of one item.
func (r *InventoryRepository) StockOf(ctx context.Context, itemID int64) (weightMg, qty int64, err error) {
	err = r.db.QueryRow(ctx,
		`SELECT COALESCE(SUM(CASE direction WHEN 'in' THEN weight_mg ELSE -weight_mg END), 0),
		        COALESCE(SUM(CASE direction WHEN 'in' THEN quantity ELSE -quantity END), 0)
		 FROM inventory_movements WHERE item_id = $1 AND shop_id = $2`, itemID, shopID(ctx)).Scan(&weightMg, &qty)
	return
}

// HasOpening reports whether an opening balance was already recorded for the item.
func (r *InventoryRepository) HasOpening(ctx context.Context, itemID int64) (bool, error) {
	var n int
	err := r.db.QueryRow(ctx, `SELECT count(*) FROM inventory_movements WHERE item_id = $1 AND shop_id = $2 AND ref_type = 'opening'`, itemID, shopID(ctx)).Scan(&n)
	return n > 0, err
}

// ListStock returns current stock per item, filtered by category and karat ("" / 0 = any).
func (r *InventoryRepository) ListStock(ctx context.Context, category string, karat int) ([]model.Stock, error) {
	rows, err := r.db.Query(ctx,
		`SELECT i.id, i.name, i.category, i.karat,
		        COALESCE(SUM(CASE m.direction WHEN 'in' THEN m.weight_mg ELSE -m.weight_mg END), 0),
		        COALESCE(SUM(CASE m.direction WHEN 'in' THEN m.quantity ELSE -m.quantity END), 0)
		 FROM items i LEFT JOIN inventory_movements m ON m.item_id = i.id
		 WHERE ($1 = '' OR i.category = $1) AND ($2 = 0 OR i.karat = $2) AND i.shop_id = $3
		 GROUP BY i.id ORDER BY i.id`, category, karat, shopID(ctx))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Stock{}
	for rows.Next() {
		var s model.Stock
		if err := rows.Scan(&s.ItemID, &s.Name, &s.Category, &s.Karat, &s.WeightMg, &s.Quantity); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// Movements lists the history of one item (0 = all items), newest first.
func (r *InventoryRepository) Movements(ctx context.Context, itemID int64, p model.Page) ([]model.Movement, int, error) {
	limit, offset := clampPage(p)
	var total int
	if err := r.db.QueryRow(ctx, `SELECT count(*) FROM inventory_movements WHERE ($1 = 0 OR item_id = $1) AND shop_id = $2`, itemID, shopID(ctx)).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx,
		`SELECT `+movementCols+` FROM inventory_movements WHERE ($1 = 0 OR item_id = $1) AND shop_id = $2 ORDER BY id DESC LIMIT $3 OFFSET $4`,
		itemID, shopID(ctx), limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []model.Movement{}
	for rows.Next() {
		var m model.Movement
		if err := rows.Scan(&m.ID, &m.ItemID, &m.Direction, &m.WeightMg, &m.Quantity, &m.RefType, &m.RefID, &m.Note, &m.CreatedAt); err != nil {
			return nil, 0, err
		}
		out = append(out, m)
	}
	return out, total, rows.Err()
}
