package service

import (
	"context"
	"errors"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
)

type LedgerService struct {
	customers *repository.CustomerRepository
	ledger    *repository.LedgerRepository
	prices    *repository.PriceRepository
}

func NewLedgerService(db DB) *LedgerService {
	return &LedgerService{
		customers: repository.NewCustomerRepository(db),
		ledger:    repository.NewLedgerRepository(db),
		prices:    repository.NewPriceRepository(db),
	}
}

// Customer returns the account history and balance of one customer. The gold balance
// is the rial balance converted to grams of 18-karat gold at today's price.
func (s *LedgerService) Customer(ctx context.Context, customerID int64) (model.Ledger, error) {
	if _, err := s.customers.Get(ctx, customerID); err != nil {
		return model.Ledger{}, err
	}
	entries, err := s.ledger.Entries(ctx, customerID)
	if err != nil {
		return model.Ledger{}, err
	}
	l := model.Ledger{CustomerID: customerID, Entries: entries}
	if n := len(entries); n > 0 {
		l.BalanceRial = entries[n-1].Balance
	}
	switch p, err := s.prices.Latest(ctx); {
	case err == nil:
		abs, sign := l.BalanceRial, int64(1)
		if abs < 0 {
			abs, sign = -abs, -1
		}
		g := sign * model.MulDiv(abs, 1000, p.Price18PerGram)
		l.BalanceGoldMg = &g
	case !errors.Is(err, model.ErrNotFound):
		return model.Ledger{}, err
	}
	return l, nil
}

// Totals lists debtors and creditors with the grand totals of each.
type Totals struct {
	model.BalanceTotals
	Debtors   []model.CustomerBalance `json:"debtors"`
	Creditors []model.CustomerBalance `json:"creditors"`
}

func (s *LedgerService) Totals(ctx context.Context) (Totals, error) {
	all, err := s.ledger.Balances(ctx)
	if err != nil {
		return Totals{}, err
	}
	t := Totals{Debtors: []model.CustomerBalance{}, Creditors: []model.CustomerBalance{}}
	for _, b := range all {
		if b.BalanceRial > 0 {
			t.Debtors = append(t.Debtors, b)
			t.TotalDebt += b.BalanceRial
		} else {
			t.Creditors = append(t.Creditors, b)
			t.TotalCredit += -b.BalanceRial
		}
	}
	return t, nil
}
