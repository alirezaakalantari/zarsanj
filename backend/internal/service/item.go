package service

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
)

type ItemService struct{ repo *repository.ItemRepository }

func NewItemService(db DB) *ItemService { return &ItemService{repo: repository.NewItemRepository(db)} }

func validateItem(i *model.Item) error {
	i.Name = trim(i.Name)
	if i.WageType == "" {
		i.WageType = model.WagePercent
	}
	if i.Code != nil {
		c := trim(*i.Code)
		if c == "" {
			i.Code = nil
		} else {
			i.Code = &c
		}
	}
	switch {
	case i.Name == "":
		return model.Invalid("name is required")
	case !oneOf(i.Category, model.ItemCategories...):
		return model.Invalid("category must be one of jewelry, coin, bar, melted, used")
	case i.Karat < 1 || i.Karat > 24:
		return model.Invalid("karat must be between 1 and 24")
	case i.WeightMg < 0 || i.WeightMg > maxWeightMg:
		return model.Invalid("weight_mg is out of range")
	case !oneOf(i.WageType, model.WagePercent, model.WageFixedPerGram):
		return model.Invalid("wage_type must be percent or fixed_per_gram")
	case i.WageValue < 0 || i.WageValue > maxAmount:
		return model.Invalid("wage_value is out of range")
	case i.WageType == model.WagePercent && i.WageValue > 10000:
		return model.Invalid("percent wage_value is in basis points (max 10000)")
	}
	return nil
}

func (s *ItemService) Create(ctx context.Context, i model.Item) (model.Item, error) {
	if err := validateItem(&i); err != nil {
		return model.Item{}, err
	}
	return s.repo.Create(ctx, i)
}

func (s *ItemService) Get(ctx context.Context, id int64) (model.Item, error) {
	return s.repo.Get(ctx, id)
}

func (s *ItemService) Update(ctx context.Context, i model.Item) (model.Item, error) {
	if err := validateItem(&i); err != nil {
		return model.Item{}, err
	}
	return s.repo.Update(ctx, i)
}

func (s *ItemService) Delete(ctx context.Context, id int64) error { return s.repo.Delete(ctx, id) }

func (s *ItemService) List(ctx context.Context, f repository.ItemFilter, p model.Page) ([]model.Item, int, error) {
	f.Search = trim(f.Search)
	if f.Category != "" && !oneOf(f.Category, model.ItemCategories...) {
		return nil, 0, model.Invalid("unknown category")
	}
	return s.repo.List(ctx, f, p)
}
