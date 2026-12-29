// Package service holds the business rules. It validates input, runs multi-step
// work inside transactions and talks to the database only through repositories.
package service

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/jackc/pgx/v5"
)

// DB is the pool: plain queries plus the ability to open a transaction.
type DB interface {
	repository.DBTX
	Begin(ctx context.Context) (pgx.Tx, error)
}

// inTx runs fn in a transaction: commit on nil, rollback on error.
func inTx(ctx context.Context, db DB, fn func(tx pgx.Tx) error) error {
	tx, err := db.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }() // no-op after a successful commit
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// Config is what the services need from the app configuration.
type Config struct {
	JWTSecret string
	VATBps    int64
	MarketURL string // where PriceService.Market reads the current price
}

// Services bundles every service so the handler layer takes one value.
type Services struct {
	Auth      *AuthService
	Customers *CustomerService
	Items     *ItemService
	Prices    *PriceService
	Inventory *InventoryService
	Invoices  *InvoiceService
	Payments  *PaymentService
	Ledger    *LedgerService
	Reports   *ReportService
	Expenses  *ExpenseService
}

func New(db DB, cfg Config) *Services {
	prices := NewPriceService(db, cfg.MarketURL)
	return &Services{
		Auth:      NewAuthService(db, cfg.JWTSecret),
		Customers: NewCustomerService(db),
		Items:     NewItemService(db),
		Prices:    prices,
		Inventory: NewInventoryService(db),
		Invoices:  NewInvoiceService(db, cfg.VATBps),
		Payments:  NewPaymentService(db),
		Ledger:    NewLedgerService(db),
		Reports:   NewReportService(db),
		Expenses:  NewExpenseService(db),
	}
}

var (
	mobileRe     = regexp.MustCompile(`^09\d{9}$`)
	nationalIDRe = regexp.MustCompile(`^\d{10}$`)
)

// Bounds on user input so int64 sums (up to 100 lines) cannot overflow.
const (
	maxWeightMg = int64(1_000_000_000)          // 1 tonne
	maxAmount   = int64(10_000_000_000)         // rials per gram (prices, fixed wages)
	maxPayment  = int64(10_000_000_000_000_000) // rials in one payment
)

func oneOf(v string, allowed ...string) bool {
	for _, a := range allowed {
		if v == a {
			return true
		}
	}
	return false
}

func notFoundAsInvalid(err error, what string) error {
	if errors.Is(err, model.ErrNotFound) {
		return model.Invalid(what + " not found")
	}
	return err
}

// Tehran has been on a fixed UTC+3:30 since 2022 (no DST).
var Tehran = time.FixedZone("IRST", 3*3600+1800)

func trim(s string) string { return strings.TrimSpace(s) }
