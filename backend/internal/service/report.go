package service

import (
	"context"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
)

type ReportService struct {
	repo   *repository.ReportRepository
	ledger *LedgerService
}

func NewReportService(db DB) *ReportService {
	return &ReportService{repo: repository.NewReportRepository(db), ledger: NewLedgerService(db)}
}

const maxRange = 366 * 24 * time.Hour * 5

// Range is [From, To). Handlers build it from inclusive from/to dates.
type Range struct{ From, To time.Time }

func (r Range) validate() error {
	if !r.To.After(r.From) {
		return model.Invalid("'to' must not be before 'from'")
	}
	if r.To.Sub(r.From) > maxRange {
		return model.Invalid("date range is too large (max 5 years)")
	}
	return nil
}

func (s *ReportService) Sales(ctx context.Context, r Range, group string) ([]repository.SalesRow, error) {
	if err := r.validate(); err != nil {
		return nil, err
	}
	if group != "" && !oneOf(group, "day", "month") {
		return nil, model.Invalid("group must be day or month")
	}
	return s.repo.Sales(ctx, r.From, r.To, group)
}

func (s *ReportService) ProfitLoss(ctx context.Context, r Range) (repository.ProfitLoss, error) {
	if err := r.validate(); err != nil {
		return repository.ProfitLoss{}, err
	}
	return s.repo.ProfitLoss(ctx, r.From, r.To)
}

// InventoryReport is stock in grams (milligrams) per karat plus the grand total.
type InventoryReport struct {
	Karats        []repository.KaratStock `json:"karats"`
	TotalWeightMg int64                   `json:"total_weight_mg"`
}

func (s *ReportService) Inventory(ctx context.Context) (InventoryReport, error) {
	ks, err := s.repo.InventoryByKarat(ctx)
	if err != nil {
		return InventoryReport{}, err
	}
	r := InventoryReport{Karats: ks}
	for _, k := range ks {
		r.TotalWeightMg += k.WeightMg
	}
	return r, nil
}

func (s *ReportService) Balances(ctx context.Context) (Totals, error) { return s.ledger.Totals(ctx) }
