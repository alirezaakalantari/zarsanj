package service

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/jackc/pgx/v5"
)

type InventoryService struct {
	db    DB
	items *repository.ItemRepository
	inv   *repository.InventoryRepository
}

func NewInventoryService(db DB) *InventoryService {
	return &InventoryService{db: db, items: repository.NewItemRepository(db), inv: repository.NewInventoryRepository(db)}
}

func (s *InventoryService) List(ctx context.Context, category string, karat int) ([]model.Stock, error) {
	if category != "" && !oneOf(category, model.ItemCategories...) {
		return nil, model.Invalid("unknown category")
	}
	return s.inv.ListStock(ctx, category, karat)
}

func (s *InventoryService) Movements(ctx context.Context, itemID int64, p model.Page) ([]model.Movement, int, error) {
	return s.inv.Movements(ctx, itemID, p)
}

// Opening records the starting stock of an item. It can be done once per item.
func (s *InventoryService) Opening(ctx context.Context, itemID, weightMg int64, qty int, note string) (model.Movement, error) {
	if weightMg <= 0 || weightMg > maxWeightMg || qty <= 0 || qty > 1_000_000 {
		return model.Movement{}, model.Invalid("weight_mg and quantity must be positive")
	}
	var out model.Movement
	err := inTx(ctx, s.db, func(tx pgx.Tx) error {
		items, inv := repository.NewItemRepository(tx), repository.NewInventoryRepository(tx)
		if _, err := items.GetForUpdate(ctx, itemID); err != nil {
			return notFoundAsInvalid(err, "item")
		}
		if has, err := inv.HasOpening(ctx, itemID); err != nil {
			return err
		} else if has {
			return model.Invalid("opening stock was already recorded for this item")
		}
		m, err := inv.AddMovement(ctx, model.Movement{
			ItemID: itemID, Direction: model.DirIn, WeightMg: weightMg, Quantity: qty, RefType: "opening", Note: trim(note),
		})
		out = m
		return err
	})
	return out, err
}
