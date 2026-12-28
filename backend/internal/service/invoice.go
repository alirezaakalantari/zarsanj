package service

import (
	"context"
	"fmt"
	"sort"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/jackc/pgx/v5"
)

const maxInvoiceLines = 100

type InvoiceService struct {
	db     DB
	vatBps int64
	repo   *repository.InvoiceRepository
	prices *repository.PriceRepository
}

func NewInvoiceService(db DB, vatBps int64) *InvoiceService {
	return &InvoiceService{db: db, vatBps: vatBps, repo: repository.NewInvoiceRepository(db), prices: repository.NewPriceRepository(db)}
}

func (s *InvoiceService) Get(ctx context.Context, id int64) (model.Invoice, error) {
	return s.repo.Get(ctx, id)
}

func (s *InvoiceService) List(ctx context.Context, f repository.InvoiceFilter, p model.Page) ([]model.Invoice, int, error) {
	if f.Kind != "" && !oneOf(f.Kind, model.InvoiceSale, model.InvoicePurchase, model.InvoiceSaleReturn) {
		return nil, 0, model.Invalid("kind must be sale, purchase or sale_return")
	}
	return s.repo.List(ctx, f, p)
}

// Create prices every line, checks stock for sales and past sales for returns, then stores the invoice and its
// stock movements in one transaction, so a failure leaves nothing half-written.
func (s *InvoiceService) Create(ctx context.Context, in model.InvoiceInput, userID int64) (model.Invoice, error) {
	if !oneOf(in.Kind, model.InvoiceSale, model.InvoicePurchase, model.InvoiceSaleReturn) {
		return model.Invoice{}, model.Invalid("kind must be sale, purchase or sale_return")
	}
	if in.CustomerID <= 0 {
		return model.Invoice{}, model.Invalid("customer_id is required")
	}
	if n := len(in.Lines); n == 0 || n > maxInvoiceLines {
		return model.Invoice{}, model.Invalid(fmt.Sprintf("an invoice needs 1 to %d lines", maxInvoiceLines))
	}
	needPrice := false
	for i := range in.Lines {
		l := &in.Lines[i]
		if l.Quantity == 0 {
			l.Quantity = 1
		}
		switch {
		case l.ItemID <= 0:
			return model.Invoice{}, model.Invalid(fmt.Sprintf("line %d: item_id is required", i+1))
		case l.Quantity < 1 || l.Quantity > 1_000_000:
			return model.Invoice{}, model.Invalid(fmt.Sprintf("line %d: quantity is out of range", i+1))
		case l.WeightMg < 0 || l.WeightMg > maxWeightMg:
			return model.Invoice{}, model.Invalid(fmt.Sprintf("line %d: weight_mg is out of range", i+1))
		case l.UnitPrice < 0 || l.UnitPrice > maxAmount:
			return model.Invoice{}, model.Invalid(fmt.Sprintf("line %d: unit_price is out of range", i+1))
		case l.ProfitBps < 0 || l.ProfitBps > 10000:
			return model.Invoice{}, model.Invalid(fmt.Sprintf("line %d: profit_bps must be 0-10000", i+1))
		case in.Kind == model.InvoicePurchase && l.ProfitBps != 0:
			return model.Invoice{}, model.Invalid(fmt.Sprintf("line %d: a purchase has no seller profit", i+1))
		}
		if l.UnitPrice == 0 {
			needPrice = true
		}
	}

	var price18 int64
	if needPrice {
		p, err := s.prices.Latest(ctx)
		if err != nil {
			return model.Invoice{}, notFoundAsInvalid(err, "gold price (record one first)")
		}
		price18 = p.Price18PerGram
	}

	vat := s.vatBps
	if in.Kind == model.InvoicePurchase {
		vat = 0
	}
	var out model.Invoice
	err := inTx(ctx, s.db, func(tx pgx.Tx) error {
		customers, items, inv, invoices := repository.NewCustomerRepository(tx), repository.NewItemRepository(tx),
			repository.NewInventoryRepository(tx), repository.NewInvoiceRepository(tx)
		if _, err := customers.Get(ctx, in.CustomerID); err != nil {
			return notFoundAsInvalid(err, "customer")
		}

		// Lock every item in id order so concurrent invoices cannot deadlock or oversell.
		ids := []int64{}
		seen := map[int64]bool{}
		for _, l := range in.Lines {
			if !seen[l.ItemID] {
				seen[l.ItemID] = true
				ids = append(ids, l.ItemID)
			}
		}
		sort.Slice(ids, func(a, b int) bool { return ids[a] < ids[b] })
		byID := map[int64]model.Item{}
		for _, id := range ids {
			it, err := items.GetForUpdate(ctx, id)
			if err != nil {
				return notFoundAsInvalid(err, fmt.Sprintf("item %d", id))
			}
			byID[id] = it
		}

		v := model.Invoice{Kind: in.Kind, CustomerID: in.CustomerID, VATBps: vat, Notes: trim(in.Notes)}
		outW, outQ := map[int64]int64{}, map[int64]int64{}
		for i, l := range in.Lines {
			item := byID[l.ItemID]
			w := l.WeightMg
			if w == 0 {
				w = item.WeightMg * int64(l.Quantity)
			}
			if w <= 0 || w > maxWeightMg {
				return model.Invalid(fmt.Sprintf("line %d: weight_mg is required for this item", i+1))
			}
			unit := l.UnitPrice
			if unit == 0 {
				unit = model.KaratPrice(price18, item.Karat)
			}
			cl := model.CalcLine(in.Kind, item, w, unit, l.ProfitBps, vat)
			cl.Quantity = l.Quantity
			v.Lines = append(v.Lines, cl)
			v.GoldAmount += cl.GoldAmount
			v.WageAmount += cl.WageAmount
			v.ProfitAmount += cl.ProfitAmount
			v.VATAmount += cl.VATAmount
			v.Total += cl.Total
			outW[l.ItemID] += w
			outQ[l.ItemID] += int64(l.Quantity)
		}

		if in.Kind == model.InvoiceSale {
			for _, id := range ids {
				w, q, err := inv.StockOf(ctx, id)
				if err != nil {
					return err
				}
				if w < outW[id] || q < outQ[id] {
					return model.Invalid(fmt.Sprintf("not enough stock for item %d (%s)", id, byID[id].Name))
				}
			}
		}

		if in.Kind == model.InvoiceSaleReturn {
			for _, id := range ids {
				w, q, err := invoices.Returnable(ctx, in.CustomerID, id)
				if err != nil {
					return err
				}
				if w < outW[id] || q < outQ[id] {
					return model.Invalid(fmt.Sprintf("return exceeds what this customer bought of item %d (%s)", id, byID[id].Name))
				}
			}
		}

		created, err := invoices.Create(ctx, v, userID)
		if err != nil {
			return err
		}
		dir := model.DirIn
		if in.Kind == model.InvoiceSale {
			dir = model.DirOut
		}
		for _, l := range created.Lines {
			if _, err := inv.AddMovement(ctx, model.Movement{
				ItemID: l.ItemID, Direction: dir, WeightMg: l.WeightMg, Quantity: l.Quantity,
				RefType: "invoice", RefID: &created.ID,
			}); err != nil {
				return err
			}
		}
		out = created
		return nil
	})
	return out, err
}

// today is a small helper for default date ranges.
func today() time.Time {
	n := time.Now().In(Tehran)
	return time.Date(n.Year(), n.Month(), n.Day(), 0, 0, 0, 0, Tehran)
}
