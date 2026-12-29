package service

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
)

// priceKarats are the karats shown with the latest price.
var priceKarats = []int{14, 18, 20, 21, 22, 24}

type PriceService struct {
	repo      *repository.PriceRepository
	marketURL string
	wake      chan struct{}
}

func NewPriceService(db DB, marketURL string) *PriceService {
	return &PriceService{repo: repository.NewPriceRepository(db), marketURL: marketURL, wake: make(chan struct{}, 1)}
}

// Create records a manual price (rials per gram of 18-karat gold) and turns automatic
// mode off, or the market would replace it within minutes.
func (s *PriceService) Create(ctx context.Context, price18 int64, userID int64) (model.PriceView, error) {
	if price18 <= 0 || price18 > maxAmount {
		return model.PriceView{}, model.Invalid("price18_per_gram must be a positive number of rials")
	}
	if err := s.repo.SetAuto(ctx, false); err != nil {
		return model.PriceView{}, err
	}
	p, err := s.repo.Create(ctx, price18, "manual", userID)
	return view(p), err
}

// Market records the current market price. The source keeps the day the price is from,
// because the market is closed on holidays.
func (s *PriceService) Market(ctx context.Context, userID int64) (model.PriceView, error) {
	price18, source, err := s.fetch(ctx)
	if err != nil {
		return model.PriceView{}, err
	}
	p, err := s.repo.Create(ctx, price18, source, userID)
	return view(p), err
}

func (s *PriceService) fetch(ctx context.Context) (price18 int64, source string, err error) {
	price18, day, err := marketPrice(ctx, s.marketURL)
	if err != nil { // the site drops a request now and then
		price18, day, err = marketPrice(ctx, s.marketURL)
	}
	if err != nil {
		return 0, "", fmt.Errorf("%w: %v", model.ErrMarket, err)
	}
	return price18, "tgju.org " + day, nil
}

func (s *PriceService) Auto(ctx context.Context) (bool, error) { return s.repo.Auto(ctx) }

// SetAuto switches the shop between the market price and its own. Turning it on takes the
// market price at once; if the market does not answer, KeepUpdated tries again later.
func (s *PriceService) SetAuto(ctx context.Context, on bool) error {
	if err := s.repo.SetAuto(ctx, on); err != nil || !on {
		return err
	}
	if _, err := s.UpdateAll(ctx); err != nil && !errors.Is(err, model.ErrMarket) {
		return err
	}
	return nil
}

// UpdateAll brings every shop in automatic mode to the market price and returns how many changed.
func (s *PriceService) UpdateAll(ctx context.Context) (int64, error) {
	price18, source, err := s.fetch(ctx)
	if err != nil {
		return 0, err
	}
	return s.repo.UpdateAll(ctx, price18, source, today())
}

// KeepUpdated runs UpdateAll now, then every interval, until ctx ends. Wake asks for an
// extra run, so a new shop does not wait for its first price.
func (s *PriceService) KeepUpdated(ctx context.Context, log *slog.Logger, interval time.Duration) {
	tick := time.NewTicker(interval)
	defer tick.Stop()
	for {
		if n, err := s.UpdateAll(ctx); err != nil && ctx.Err() == nil {
			log.Warn("automatic gold price", "err", err)
		} else if n > 0 {
			log.Info("automatic gold price", "shops", n)
		}
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		case <-s.wake:
		}
	}
}

func (s *PriceService) Wake() {
	select {
	case s.wake <- struct{}{}:
	default: // a run is already waiting
	}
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
