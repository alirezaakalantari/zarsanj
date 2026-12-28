package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/jackc/pgx/v5"
)

type PaymentService struct {
	db   DB
	repo *repository.PaymentRepository
}

func NewPaymentService(db DB) *PaymentService {
	return &PaymentService{db: db, repo: repository.NewPaymentRepository(db)}
}

func (s *PaymentService) Get(ctx context.Context, id int64) (model.Payment, error) {
	return s.repo.Get(ctx, id)
}

func (s *PaymentService) List(ctx context.Context, f repository.PaymentFilter, p model.Page) ([]model.Payment, int, error) {
	if f.ChequeStatus != "" && !oneOf(f.ChequeStatus, model.ChequePending, model.ChequeCleared, model.ChequeBounced) {
		return nil, 0, model.Invalid("cheque_status must be pending, cleared or bounced")
	}
	return s.repo.List(ctx, f, p)
}

// invoiceDirection is the payment direction that settles each invoice kind:
// customers pay us for sales; we pay them for purchases and returns.
var invoiceDirection = map[string]string{
	model.InvoiceSale:       model.PayReceive,
	model.InvoicePurchase:   model.PayPay,
	model.InvoiceSaleReturn: model.PayPay,
}

// Create records a payment. Gold payments are valued in rials at today's price.
// A payment tied to an invoice must match its customer and direction and may not
// exceed what is still unpaid on it.
func (s *PaymentService) Create(ctx context.Context, in model.PaymentInput, userID int64) (model.Payment, error) {
	switch {
	case in.CustomerID <= 0:
		return model.Payment{}, model.Invalid("customer_id is required")
	case !oneOf(in.Direction, model.PayReceive, model.PayPay):
		return model.Payment{}, model.Invalid("direction must be receive or pay")
	case !oneOf(in.Method, model.PayMethods...):
		return model.Payment{}, model.Invalid("method must be cash, card, cheque or gold")
	}
	p := model.Payment{CustomerID: in.CustomerID, InvoiceID: in.InvoiceID, Direction: in.Direction, Method: in.Method,
		Notes: trim(in.Notes), PaidAt: time.Now()}
	if in.PaidAt != nil {
		p.PaidAt = *in.PaidAt
	}

	if in.Method == "gold" {
		if in.WeightMg <= 0 || in.WeightMg > maxWeightMg || in.Karat < 1 || in.Karat > 24 {
			return model.Payment{}, model.Invalid("gold payments need weight_mg and karat (1-24)")
		}
		price, err := repository.NewPriceRepository(s.db).Latest(ctx)
		if err != nil {
			return model.Payment{}, notFoundAsInvalid(err, "gold price (record one first)")
		}
		p.WeightMg, p.Karat = &in.WeightMg, &in.Karat
		p.Amount = model.GoldValue(in.WeightMg, model.KaratPrice(price.Price18PerGram, in.Karat))
		if p.Amount <= 0 {
			return model.Payment{}, model.Invalid("gold value rounds to zero")
		}
	} else {
		if in.Amount <= 0 || in.Amount > maxPayment {
			return model.Payment{}, model.Invalid("amount must be a positive number of rials")
		}
		if in.WeightMg != 0 || in.Karat != 0 {
			return model.Payment{}, model.Invalid("weight_mg and karat are only for gold payments")
		}
		p.Amount = in.Amount
	}

	number, bank := trim(in.ChequeNumber), trim(in.ChequeBank)
	if in.Method == "cheque" {
		if number == "" || len(number) > 50 || len(bank) > 100 {
			return model.Payment{}, model.Invalid("a cheque needs cheque_number (max 50 characters); cheque_bank is at most 100")
		}
		if _, err := time.Parse(time.DateOnly, in.ChequeDueDate); err != nil {
			return model.Payment{}, model.Invalid("a cheque needs cheque_due_date like 2026-12-31")
		}
		status := model.ChequePending
		p.ChequeNumber, p.ChequeBank, p.ChequeDueDate, p.ChequeStatus = number, bank, &in.ChequeDueDate, &status
	} else if number != "" || bank != "" || in.ChequeDueDate != "" {
		return model.Payment{}, model.Invalid("cheque fields are only for cheque payments")
	}

	var out model.Payment
	err := inTx(ctx, s.db, func(tx pgx.Tx) error {
		if _, err := repository.NewCustomerRepository(tx).Get(ctx, p.CustomerID); err != nil {
			return notFoundAsInvalid(err, "customer")
		}
		if p.InvoiceID != nil {
			invoices := repository.NewInvoiceRepository(tx)
			if err := invoices.Lock(ctx, *p.InvoiceID); err != nil {
				return notFoundAsInvalid(err, "invoice")
			}
			inv, err := invoices.Get(ctx, *p.InvoiceID)
			if err != nil {
				return err
			}
			switch {
			case inv.CustomerID != p.CustomerID:
				return model.Invalid("invoice belongs to another customer")
			case invoiceDirection[inv.Kind] != p.Direction:
				return model.Invalid(fmt.Sprintf("a %s invoice is settled with direction %s", inv.Kind, invoiceDirection[inv.Kind]))
			case p.Amount > inv.Total-inv.PaidAmount:
				return model.Invalid(fmt.Sprintf("payment exceeds the unpaid amount of the invoice (%d)", inv.Total-inv.PaidAmount))
			}
		}
		created, err := repository.NewPaymentRepository(tx).Create(ctx, p, userID)
		out = created
		return err
	})
	return out, err
}

// SettleCheque marks a pending cheque as cleared or bounced. Both are final: after a
// bounce the debt is back and the customer pays again with a new payment.
func (s *PaymentService) SettleCheque(ctx context.Context, id int64, status string) (model.Payment, error) {
	if !oneOf(status, model.ChequeCleared, model.ChequeBounced) {
		return model.Payment{}, model.Invalid("status must be cleared or bounced")
	}
	p, err := s.repo.SettleCheque(ctx, id, status)
	if errors.Is(err, model.ErrNotFound) {
		if _, err := s.repo.Get(ctx, id); err != nil {
			return model.Payment{}, err
		}
		return model.Payment{}, model.Invalid("only a pending cheque can be settled")
	}
	return p, err
}
