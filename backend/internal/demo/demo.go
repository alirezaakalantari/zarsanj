// Package demo fills an empty database with a believable gold shop, for presentations.
// All names, numbers and prices are made up.
package demo

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
	"github.com/jackc/pgx/v5"
)

const days = 110 // history length, ending yesterday

// ErrNotEmpty protects a real shop's data from getting demo rows mixed in.
var ErrNotEmpty = errors.New("database already has customers, items or prices; demo data needs an empty one")

type item struct {
	name, category, code string
	karat                int
	weightMg, wageBps    int64
	id                   int64
	stock                int
}

type seeder struct {
	ctx    context.Context
	tx     pgx.Tx
	svc    *service.Services
	rng    *rand.Rand
	userID int64
	now    time.Time
}

// Seed fills the first shop. It runs in one transaction through the normal services, so totals, stock and
// balances obey the same rules as real use; only the dates are moved into the past.
func Seed(ctx context.Context, db service.DB, cfg service.Config, cashierPassword string) error {
	tx, err := db.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var used bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM customers) OR EXISTS (SELECT 1 FROM items) OR EXISTS (SELECT 1 FROM gold_prices)`).Scan(&used); err != nil {
		return err
	}
	if used {
		return ErrNotEmpty
	}
	var shop int64
	if err := tx.QueryRow(ctx, `SELECT COALESCE(min(id), 0) FROM shops`).Scan(&shop); err != nil {
		return err
	}
	if shop == 0 {
		return errors.New("no shop yet; run seed-admin first")
	}
	ctx = repository.WithShop(ctx, shop)
	svc := service.New(tx, cfg)
	cashier, err := svc.Auth.CreateUser(ctx, "سارا محمدی", "cashier", cashierPassword, model.RoleCashier)
	if err != nil {
		return err
	}
	// Fixed seed: every presentation shows the same shop.
	s := &seeder{ctx: ctx, tx: tx, svc: svc, rng: rand.New(rand.NewSource(1405)), userID: cashier.ID, now: time.Now().In(service.Tehran)}
	if err := s.run(); err != nil {
		return err
	}
	// End on the real price of today; without internet the made-up one stays.
	if err := svc.Prices.SetAuto(ctx, true); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// at returns a business-hours moment the given number of days ago.
func (s *seeder) at(daysAgo int) time.Time {
	return time.Date(s.now.Year(), s.now.Month(), s.now.Day()-daysAgo, 10+s.rng.Intn(9), s.rng.Intn(60), 0, 0, service.Tehran)
}

func (s *seeder) run() error {
	people := func(kind string, names ...string) ([]int64, error) {
		ids := []int64{}
		for _, name := range names {
			c, err := s.svc.Customers.Create(s.ctx, model.Customer{Name: name, Kind: kind,
				Mobile: fmt.Sprintf("0912000%04d", 1000+s.rng.Intn(9000))})
			if err != nil {
				return nil, err
			}
			ids = append(ids, c.ID)
		}
		return ids, nil
	}
	buyers, err := people(model.KindCustomer, "مریم احمدی", "رضا کریمی", "زهرا موسوی", "حسین رحیمی", "نرگس صادقی",
		"امیر جعفری", "فاطمه نوری", "محمد قاسمی", "الهام شریفی", "سعید مرادی")
	if err != nil {
		return err
	}
	suppliers, err := people(model.KindSupplier, "کارگاه طلاسازی پارس", "بنکداری زرین", "پخش طلای نگین")
	if err != nil {
		return err
	}

	items := []*item{
		{name: "انگشتر سولیتر", category: "jewelry", code: "R-101", karat: 18, weightMg: 3_200, wageBps: 1_200},
		{name: "حلقه ازدواج ساده", category: "jewelry", code: "R-102", karat: 18, weightMg: 4_100, wageBps: 700},
		{name: "گردنبند پروانه", category: "jewelry", code: "N-201", karat: 18, weightMg: 5_600, wageBps: 1_500},
		{name: "زنجیر کارتیه", category: "jewelry", code: "N-202", karat: 18, weightMg: 8_300, wageBps: 900},
		{name: "دستبند تنیس", category: "jewelry", code: "B-301", karat: 18, weightMg: 7_450, wageBps: 1_800},
		{name: "النگو دامله", category: "jewelry", code: "B-302", karat: 18, weightMg: 11_200, wageBps: 600},
		{name: "گوشواره حلقه‌ای", category: "jewelry", code: "E-401", karat: 18, weightMg: 2_750, wageBps: 1_100},
		{name: "پلاک اسم", category: "jewelry", code: "P-501", karat: 18, weightMg: 1_900, wageBps: 1_600},
		{name: "شمش ۵ گرمی", category: "bar", code: "S-605", karat: 24, weightMg: 5_000, wageBps: 150},
	}
	for _, it := range items {
		code := it.code
		created, err := s.svc.Items.Create(s.ctx, model.Item{Name: it.name, Category: it.category, Karat: it.karat,
			WeightMg: it.weightMg, WageType: model.WagePercent, WageValue: it.wageBps, Code: &code})
		if err != nil {
			return err
		}
		it.id, it.stock = created.ID, 8+s.rng.Intn(5)
		if _, err := s.svc.Inventory.Opening(s.ctx, it.id, it.weightMg*int64(it.stock), it.stock, "موجودی اول دوره"); err != nil {
			return err
		}
	}
	start := s.at(days + 1)
	for _, table := range []string{"customers", "items", "inventory_movements"} {
		if _, err := s.tx.Exec(s.ctx, `UPDATE `+table+` SET created_at = $1`, start); err != nil {
			return err
		}
	}

	price, cheque := int64(240_500_000), 0
	for d := days; d >= 1; d-- {
		if d%3 == 1 { // d = 1 included, so the latest price is yesterday's
			price += int64(s.rng.Intn(28)-10) * 100_000
			p, err := s.svc.Prices.Create(s.ctx, price, s.userID)
			if err != nil {
				return err
			}
			opening := time.Date(s.now.Year(), s.now.Month(), s.now.Day()-d, 9, 30, 0, 0, service.Tehran)
			if err := s.backdate("gold_prices", p.ID, opening); err != nil {
				return err
			}
		} else if d == days {
			p, err := s.svc.Prices.Create(s.ctx, price, s.userID)
			if err != nil {
				return err
			}
			if err := s.backdate("gold_prices", p.ID, start); err != nil {
				return err
			}
		}

		// Restock whatever is running low from a supplier.
		for _, it := range items {
			if it.stock > 3 {
				continue
			}
			when := time.Date(s.now.Year(), s.now.Month(), s.now.Day()-d, 9, 40, 0, 0, service.Tehran)
			inv, err := s.invoice(model.InvoicePurchase, suppliers[s.rng.Intn(len(suppliers))], it, 6, when)
			if err != nil {
				return err
			}
			if err := s.pay(inv, model.PayPay, "card", inv.Total*int64(70+s.rng.Intn(31))/100, when.Add(10*time.Minute)); err != nil {
				return err
			}
		}

		for n := s.rng.Intn(3); n > 0; n-- {
			it, when := items[s.rng.Intn(len(items))], s.at(d)
			inv, err := s.invoice(model.InvoiceSale, buyers[s.rng.Intn(len(buyers))], it, 1, when)
			if err != nil {
				return err
			}
			paid := when.Add(5 * time.Minute)
			switch s.rng.Intn(10) {
			case 0, 1: // part in cash, the rest stays as debt
				err = s.pay(inv, model.PayReceive, "cash", inv.Total/2, paid)
			case 2, 3: // half by card, half by a cheque due in two months
				if err = s.pay(inv, model.PayReceive, "card", inv.Total/2, paid); err == nil {
					cheque++
					err = s.cheque(inv, inv.Total-inv.Total/2, paid, d-60, cheque)
				}
			case 4:
				err = s.pay(inv, model.PayReceive, "cash", inv.Total, paid)
			default:
				err = s.pay(inv, model.PayReceive, "card", inv.Total, paid)
			}
			if err != nil {
				return err
			}
			if d%25 == 0 {
				if _, err := s.invoice(model.InvoiceSaleReturn, inv.CustomerID, it, 1, when.Add(30*time.Minute)); err != nil {
					return err
				}
			}
		}
	}

	// The story for the demo: one cheque overdue, two due this week, one bounced.
	for i, dueInDays := range []int{-2, 2, 5, -12} {
		inv, err := s.invoice(model.InvoiceSale, buyers[i], items[i], 1, s.at(20+i))
		if err != nil {
			return err
		}
		cheque++
		if err := s.cheque(inv, inv.Total, inv.CreatedAt.Add(5*time.Minute), -dueInDays, cheque); err != nil {
			return err
		}
	}
	return s.terms(buyers)
}

// terms adds old debts, credit limits and the running costs of the shop. No random
// numbers here, so the trades above stay the same.
func (s *seeder) terms(buyers []int64) error {
	for i, t := range []struct{ opening, limit int64 }{
		{85_000_000, 4_800_000_000}, // مریم احمدی
		{0, 2_300_000_000},          // رضا کریمی: one more ring goes over the limit
		{0, 4_000_000_000},          // زهرا موسوی
		{-40_000_000, 0},            // حسین رحیمی: we owed them
	} {
		c, err := s.svc.Customers.Get(s.ctx, buyers[i])
		if err != nil {
			return err
		}
		if _, err := s.svc.Customers.Update(s.ctx, c, &t.opening, &t.limit); err != nil {
			return err
		}
	}
	for _, e := range []struct {
		category, notes string
		amount          int64
		daysAgo         []int
	}{
		{"rent", "اجاره مغازه", 650_000_000, []int{95, 65, 35, 5}},
		{"salary", "حقوق فروشنده", 280_000_000, []int{98, 68, 38, 8}},
		{"utilities", "برق، آب و اینترنت", 24_000_000, []int{90, 60, 30, 3}},
		{"supplies", "جعبه و کیف بسته‌بندی", 31_000_000, []int{72, 20}},
	} {
		for _, d := range e.daysAgo {
			if _, err := s.svc.Expenses.Create(s.ctx, model.Expense{Category: e.category, Amount: e.amount,
				SpentOn: s.now.AddDate(0, 0, -d).Format(time.DateOnly), Notes: e.notes}, s.userID); err != nil {
				return err
			}
		}
	}
	return nil
}

// backdate moves a row's created_at; table is always one of our own constants.
func (s *seeder) backdate(table string, id int64, when time.Time) error {
	_, err := s.tx.Exec(s.ctx, `UPDATE `+table+` SET created_at = $2 WHERE id = $1`, id, when)
	return err
}

func (s *seeder) invoice(kind string, customerID int64, it *item, qty int, when time.Time) (model.Invoice, error) {
	line := model.InvoiceLineInput{ItemID: it.id, Quantity: qty}
	if kind != model.InvoicePurchase {
		line.ProfitBps = 700
	}
	inv, err := s.svc.Invoices.Create(s.ctx, model.InvoiceInput{Kind: kind, CustomerID: customerID, Lines: []model.InvoiceLineInput{line}}, s.userID)
	if err != nil {
		return inv, fmt.Errorf("%s of %s: %w", kind, it.name, err)
	}
	if kind == model.InvoiceSale {
		it.stock -= qty
	} else {
		it.stock += qty
	}
	inv.CreatedAt = when
	if err := s.backdate("invoices", inv.ID, when); err != nil {
		return inv, err
	}
	_, err = s.tx.Exec(s.ctx, `UPDATE inventory_movements SET created_at = $2 WHERE ref_type = 'invoice' AND ref_id = $1`, inv.ID, when)
	return inv, err
}

func (s *seeder) pay(inv model.Invoice, direction, method string, amount int64, when time.Time) error {
	p, err := s.svc.Payments.Create(s.ctx, model.PaymentInput{CustomerID: inv.CustomerID, InvoiceID: &inv.ID,
		Direction: direction, Method: method, Amount: amount, PaidAt: &when}, s.userID)
	if err != nil {
		return err
	}
	return s.backdate("payments", p.ID, when)
}

// cheque records a cheque received for a sale. One that fell due over a week ago is
// already settled; exactly the ones 12 days past due bounced.
func (s *seeder) cheque(inv model.Invoice, amount int64, when time.Time, dueDaysAgo, n int) error {
	due := s.now.AddDate(0, 0, -dueDaysAgo)
	banks := []string{"ملت", "ملی", "صادرات", "سامان"}
	p, err := s.svc.Payments.Create(s.ctx, model.PaymentInput{CustomerID: inv.CustomerID, InvoiceID: &inv.ID,
		Direction: model.PayReceive, Method: "cheque", Amount: amount, PaidAt: &when,
		ChequeNumber: fmt.Sprintf("%06d", 410_000+n*137), ChequeBank: banks[n%len(banks)],
		ChequeDueDate: due.Format(time.DateOnly)}, s.userID)
	if err != nil {
		return err
	}
	if err := s.backdate("payments", p.ID, when); err != nil {
		return err
	}
	if dueDaysAgo <= 7 {
		return nil
	}
	status := model.ChequeCleared
	if dueDaysAgo == 12 {
		status = model.ChequeBounced
	}
	if _, err := s.svc.Payments.SettleCheque(s.ctx, p.ID, status); err != nil {
		return err
	}
	_, err = s.tx.Exec(s.ctx, `UPDATE payments SET cheque_settled_at = $2 WHERE id = $1`, p.ID, due)
	return err
}
