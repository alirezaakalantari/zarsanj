package service

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
)

// priceKarats are the karats shown with the latest price.
var priceKarats = []int{14, 18, 20, 21, 22, 24}

type PriceService struct{ repo *repository.PriceRepository }

func NewPriceService(db DB) *PriceService {
	return &PriceService{repo: repository.NewPriceRepository(db)}
}

// Create records a manual price (rials per gram of 18-karat gold).
func (s *PriceService) Create(ctx context.Context, price18 int64, userID int64) (model.PriceView, error) {
	if price18 <= 0 || price18 > maxAmount {
		return model.PriceView{}, model.Invalid("price18_per_gram must be a positive number of rials")
	}
	p, err := s.repo.Create(ctx, price18, "manual", userID)
	return view(p), err
}

// Latest returns ErrNotFound until the first price is recorded.
func (s *PriceService) Latest(ctx context.Context) (model.PriceView, error) {
	p, err := s.repo.Latest(ctx)
	if err != nil {
		return model.PriceView{}, err
	}
	return view(p), nil
}

func (s *PriceService) History(ctx context.Context, p model.Page) ([]model.GoldPrice, int, error) {
	return s.repo.History(ctx, p)
}

func view(p model.GoldPrice) model.PriceView {
	v := model.PriceView{GoldPrice: p, Karats: map[int]int64{}}
	for _, k := range priceKarats {
		v.Karats[k] = model.KaratPrice(p.Price18PerGram, k)
	}
	return v
}
