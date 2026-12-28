package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/demo"
	"github.com/alirezaakalantari/zarsanj/backend/internal/platform/postgres"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
)

// These tests run the whole stack (handlers, services, repositories) against a real
// PostgreSQL database. Set TEST_DB_URL to a throwaway database; its tables are emptied.

type testEnv struct {
	t *testing.T
	h http.Handler
}

func newEnv(t *testing.T) *testEnv {
	t.Helper()
	url := os.Getenv("TEST_DB_URL")
	if url == "" {
		t.Skip("TEST_DB_URL not set")
	}
	ctx := context.Background()
	pool, err := postgres.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := postgres.Migrate(ctx, pool, "up"); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `TRUNCATE users, customers, items, gold_prices, inventory_movements, invoices, invoice_lines, payments RESTART IDENTITY CASCADE; ALTER SEQUENCE invoice_number_seq RESTART`); err != nil {
		t.Fatal(err)
	}
	svc := service.New(pool, service.Config{JWTSecret: "test-secret-0123456789", VATBps: 1000})
	for _, u := range [][3]string{{"owner", "owner-pass-1", "owner"}, {"cashier", "cashier-pass-1", "cashier"}} {
		if _, err := svc.Auth.CreateUser(ctx, u[0], u[0], u[1], u[2]); err != nil {
			t.Fatal(err)
		}
	}
	return &testEnv{t: t, h: NewRouter(discard, repository.NewHealthRepository(pool), svc, "*")}
}

// call sends a JSON request and decodes the JSON response into a map.
func (e *testEnv) call(method, path, token string, body any) (int, map[string]any) {
	e.t.Helper()
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, req)
	out := map[string]any{}
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec.Code, out
}

func (e *testEnv) login(user, pass string) string {
	e.t.Helper()
	code, out := e.call("POST", "/auth/login", "", map[string]string{"username": user, "password": pass})
	if code != 200 {
		e.t.Fatalf("login %s: %d %v", user, code, out)
	}
	return out["token"].(string)
}

func (e *testEnv) want(code int, method, path, token string, body any) map[string]any {
	e.t.Helper()
	got, out := e.call(method, path, token, body)
	if got != code {
		e.t.Fatalf("%s %s: status %d, want %d: %v", method, path, got, code, out)
	}
	return out
}

func num(m map[string]any, key string) int64 {
	f, _ := m[key].(float64)
	return int64(f)
}

func TestAuthAndRoles(t *testing.T) {
	e := newEnv(t)
	e.want(401, "POST", "/auth/login", "", map[string]string{"username": "owner", "password": "wrong"})
	e.want(401, "POST", "/auth/login", "", map[string]string{"username": "nobody", "password": "whatever1"})
	e.want(401, "GET", "/customers", "", nil)
	e.want(401, "GET", "/customers", "garbage", nil)

	owner, cashier := e.login("owner", "owner-pass-1"), e.login("cashier", "cashier-pass-1")
	if me := e.want(200, "GET", "/auth/me", owner, nil); me["role"] != "owner" {
		t.Fatalf("me = %v", me)
	}
	e.want(403, "POST", "/prices", cashier, map[string]int64{"price18_per_gram": 100})
	e.want(403, "GET", "/reports/inventory", cashier, nil)
	e.want(403, "POST", "/users", cashier, map[string]string{})
	e.want(201, "POST", "/users", owner, map[string]string{"name": "n", "username": "second", "password": "password-2", "role": "cashier"})
	e.want(400, "POST", "/users", owner, map[string]string{"name": "n", "username": "second", "password": "password-2", "role": "cashier"}) // duplicate
}

func TestCustomersCRUD(t *testing.T) {
	e := newEnv(t)
	tok := e.login("cashier", "cashier-pass-1")
	e.want(400, "POST", "/customers", tok, map[string]string{"name": ""})
	e.want(400, "POST", "/customers", tok, map[string]string{"name": "x", "mobile": "123"})
	e.want(400, "POST", "/customers", tok, map[string]any{"name": "x", "unknown_field": 1})
	c := e.want(201, "POST", "/customers", tok, map[string]string{"name": "علی رضایی", "mobile": "09121234567", "kind": "customer"})
	e.want(201, "POST", "/customers", tok, map[string]string{"name": "طلاساز یکم", "kind": "supplier"})
	id := strconv.FormatInt(num(c, "id"), 10)

	if l := e.want(200, "GET", "/customers?q=0912", tok, nil); num(l, "total") != 1 {
		t.Fatalf("search by mobile: %v", l)
	}
	if l := e.want(200, "GET", "/customers?kind=supplier", tok, nil); num(l, "total") != 1 {
		t.Fatalf("filter by kind: %v", l)
	}
	if l := e.want(200, "GET", "/customers?limit=1", tok, nil); len(l["data"].([]any)) != 1 || num(l, "total") != 2 {
		t.Fatalf("paging: %v", l)
	}
	e.want(200, "PUT", "/customers/"+id, tok, map[string]string{"name": "علی رضایی (ویرایش)", "kind": "customer"})
	e.want(404, "GET", "/customers/9999", tok, nil)
	e.want(403, "DELETE", "/customers/"+id, tok, nil)
	e.want(204, "DELETE", "/customers/"+id, e.login("owner", "owner-pass-1"), nil)
	e.want(404, "GET", "/customers/"+id, tok, nil)
}

func TestItemsAndPrices(t *testing.T) {
	e := newEnv(t)
	owner := e.login("owner", "owner-pass-1")
	e.want(404, "GET", "/prices/latest", owner, nil)
	e.want(400, "POST", "/prices", owner, map[string]int64{"price18_per_gram": 0})
	p := e.want(201, "POST", "/prices", owner, map[string]int64{"price18_per_gram": 90_000_000})
	if k := p["karats"].(map[string]any); int64(k["24"].(float64)) != 120_000_000 || int64(k["18"].(float64)) != 90_000_000 {
		t.Fatalf("karats = %v", k)
	}
	if got := e.want(200, "GET", "/prices/latest", owner, nil); num(got, "price18_per_gram") != 90_000_000 {
		t.Fatalf("latest = %v", got)
	}

	e.want(400, "POST", "/items", owner, map[string]any{"name": "x", "category": "nope", "karat": 18})
	e.want(400, "POST", "/items", owner, map[string]any{"name": "x", "category": "coin", "karat": 30})
	e.want(201, "POST", "/items", owner, map[string]any{"name": "سکه", "category": "coin", "karat": 21, "code": "C-1"})
	e.want(409, "POST", "/items", owner, map[string]any{"name": "سکه دوم", "category": "coin", "karat": 21, "code": "C-1"})
	e.want(201, "POST", "/items", owner, map[string]any{"name": "گردنبند", "category": "jewelry", "karat": 18})
	if l := e.want(200, "GET", "/items?category=coin&karat=21", owner, nil); num(l, "total") != 1 {
		t.Fatalf("filter = %v", l)
	}
}

// TestTradeFlow walks a shop day: price, stock, sale, payments, return, ledger, reports.
func TestTradeFlow(t *testing.T) {
	e := newEnv(t)
	owner := e.login("owner", "owner-pass-1")
	cashier := e.login("cashier", "cashier-pass-1")

	e.want(201, "POST", "/prices", owner, map[string]int64{"price18_per_gram": 100_000_000})
	item := e.want(201, "POST", "/items", owner, map[string]any{"name": "انگشتر", "category": "jewelry", "karat": 18, "wage_type": "percent", "wage_value": 700})
	cust := e.want(201, "POST", "/customers", cashier, map[string]string{"name": "مشتری"})
	itemID, custID := num(item, "id"), num(cust, "id")
	ids := strconv.FormatInt(itemID, 10)

	sale := map[string]any{"kind": "sale", "customer_id": custID,
		"lines": []map[string]any{{"item_id": itemID, "quantity": 2, "weight_mg": 10_000, "profit_bps": 500}}}

	// No stock yet: selling must fail and leave nothing behind.
	e.want(400, "POST", "/invoices", cashier, sale)
	if l := e.want(200, "GET", "/invoices", cashier, nil); num(l, "total") != 0 {
		t.Fatalf("failed sale left an invoice: %v", l)
	}

	e.want(403, "POST", "/inventory/opening", cashier, map[string]any{"item_id": itemID, "weight_mg": 100_000, "quantity": 10})
	e.want(201, "POST", "/inventory/opening", owner, map[string]any{"item_id": itemID, "weight_mg": 100_000, "quantity": 10})
	e.want(400, "POST", "/inventory/opening", owner, map[string]any{"item_id": itemID, "weight_mg": 1, "quantity": 1}) // only once

	inv := e.want(201, "POST", "/invoices", cashier, sale)
	// 10 g at 100,000,000/g: gold 1,000,000,000; wage 7%; profit 5%; VAT 10% of wage+profit.
	if num(inv, "gold_amount") != 1_000_000_000 || num(inv, "wage_amount") != 70_000_000 ||
		num(inv, "profit_amount") != 50_000_000 || num(inv, "vat_amount") != 12_000_000 || num(inv, "total") != 1_132_000_000 {
		t.Fatalf("invoice amounts: %v", inv)
	}
	invID := strconv.FormatInt(num(inv, "id"), 10)
	if num(inv, "number") != 1 || len(inv["lines"].([]any)) != 1 {
		t.Fatalf("invoice header: %v", inv)
	}

	stock := e.want(200, "GET", "/inventory", cashier, nil)["data"].([]any)[0].(map[string]any)
	if num(stock, "weight_mg") != 90_000 || num(stock, "quantity") != 8 {
		t.Fatalf("stock after sale = %v", stock)
	}
	// Selling more than what is left is refused (90 g left, ask 100 g).
	over := map[string]any{"kind": "sale", "customer_id": custID, "lines": []map[string]any{{"item_id": itemID, "quantity": 1, "weight_mg": 100_000}}}
	e.want(400, "POST", "/invoices", cashier, over)

	// Payments: partial cash, then gold, then an overpayment that must be refused.
	pay := func(body map[string]any) map[string]any { return e.want(201, "POST", "/payments", cashier, body) }
	pay(map[string]any{"customer_id": custID, "invoice_id": num(inv, "id"), "direction": "receive", "method": "cash", "amount": 500_000_000})
	g := pay(map[string]any{"customer_id": custID, "invoice_id": num(inv, "id"), "direction": "receive", "method": "gold", "weight_mg": 2_000, "karat": 24})
	if num(g, "amount") != 2_000*133_333_333/1000+1 && num(g, "amount") != 266_666_666 { // 24k = 133,333,333 rials/g, rounded
		t.Fatalf("gold payment amount = %v", g)
	}
	e.want(400, "POST", "/payments", cashier, map[string]any{"customer_id": custID, "invoice_id": num(inv, "id"), "direction": "receive", "method": "cash", "amount": 1_000_000_000})
	e.want(400, "POST", "/payments", cashier, map[string]any{"customer_id": custID, "invoice_id": num(inv, "id"), "direction": "pay", "method": "cash", "amount": 1}) // wrong direction
	e.want(400, "POST", "/payments", cashier, map[string]any{"customer_id": custID, "direction": "receive", "method": "cash", "amount": 0})
	if got := e.want(200, "GET", "/invoices/"+invID, cashier, nil); num(got, "paid_amount") != 500_000_000+num(g, "amount") {
		t.Fatalf("paid_amount = %v", got)
	}
	if l := e.want(200, "GET", "/payments?customer_id="+strconv.FormatInt(custID, 10), cashier, nil); num(l, "total") != 2 {
		t.Fatalf("payments list = %v", l)
	}

	// A return of 2 g puts stock back and lowers the balance.
	ret := e.want(201, "POST", "/invoices", cashier, map[string]any{"kind": "sale_return", "customer_id": custID,
		"lines": []map[string]any{{"item_id": itemID, "quantity": 1, "weight_mg": 2_000, "profit_bps": 500}}})
	if num(ret, "total") != 226_400_000 {
		t.Fatalf("return total = %v", ret)
	}
	stock = e.want(200, "GET", "/inventory?karat=18", cashier, nil)["data"].([]any)[0].(map[string]any)
	if num(stock, "weight_mg") != 92_000 || num(stock, "quantity") != 9 {
		t.Fatalf("stock after return = %v", stock)
	}

	// Only what this customer bought, minus earlier returns (8 g / 1 piece left), can come back.
	giveBack := func(cust, weight int64, qty int) map[string]any {
		return map[string]any{"kind": "sale_return", "customer_id": cust,
			"lines": []map[string]any{{"item_id": itemID, "quantity": qty, "weight_mg": weight}}}
	}
	e.want(400, "POST", "/invoices", cashier, giveBack(custID, 8_001, 1))
	e.want(400, "POST", "/invoices", cashier, giveBack(custID, 1_000, 2))
	stranger := e.want(201, "POST", "/customers", cashier, map[string]string{"name": "=1+1"})
	e.want(400, "POST", "/invoices", cashier, giveBack(num(stranger, "id"), 1_000, 1))

	// Ledger: 1,132,000,000 - 500,000,000 - gold payment - 226,400,000.
	led := e.want(200, "GET", "/customers/"+strconv.FormatInt(custID, 10)+"/ledger", cashier, nil)
	wantBal := 1_132_000_000 - 500_000_000 - num(g, "amount") - 226_400_000
	if num(led, "balance_rial") != wantBal || len(led["entries"].([]any)) != 4 {
		t.Fatalf("ledger = %v (want balance %d)", led, wantBal)
	}
	if led["balance_gold_mg"] == nil {
		t.Fatal("balance_gold_mg missing although a price exists")
	}

	// Purchase from the same customer reduces what they owe; the item cannot be deleted now.
	e.want(201, "POST", "/invoices", cashier, map[string]any{"kind": "purchase", "customer_id": custID,
		"lines": []map[string]any{{"item_id": itemID, "weight_mg": 1_000}}})
	e.want(409, "DELETE", "/items/"+ids, owner, nil)
	e.want(409, "DELETE", "/customers/"+strconv.FormatInt(custID, 10), owner, nil)

	// Reports (owner only).
	bal := e.want(200, "GET", "/ledger/totals", owner, nil)
	if num(bal, "total_debt") <= 0 || len(bal["debtors"].([]any)) != 1 {
		t.Fatalf("totals = %v", bal)
	}
	pl := e.want(200, "GET", "/reports/profit-loss", owner, nil)
	if num(pl, "wage_income") != 70_000_000-14_000_000 || num(pl, "profit_income") != 50_000_000-10_000_000 {
		t.Fatalf("profit-loss = %v", pl)
	}
	sales := e.want(200, "GET", "/reports/sales?group=month", owner, nil)["data"].([]any)
	if len(sales) != 1 || num(sales[0].(map[string]any), "net_total") != 1_132_000_000-226_400_000 {
		t.Fatalf("sales report = %v", sales)
	}
	invRep := e.want(200, "GET", "/reports/inventory", owner, nil)
	if num(invRep, "total_weight_mg") != 93_000 {
		t.Fatalf("inventory report = %v", invRep)
	}
	e.want(400, "GET", "/reports/sales?from=2026-13-40", owner, nil)

	// A name that looks like a formula must reach Excel as text.
	e.want(201, "POST", "/payments", cashier, map[string]any{"customer_id": num(stranger, "id"), "direction": "receive", "method": "cash", "amount": 5})
	req := httptest.NewRequest("GET", "/reports/balances?format=csv", nil)
	req.Header.Set("Authorization", "Bearer "+owner)
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, req)
	if rec.Code != 200 || !strings.HasPrefix(rec.Header().Get("Content-Type"), "text/csv") || !strings.Contains(rec.Body.String(), "customer_id,name") ||
		!strings.Contains(rec.Body.String(), ",'=1+1,,-5") {
		t.Fatalf("csv: %d %q %s", rec.Code, rec.Header().Get("Content-Type"), rec.Body)
	}
}

func TestInvoiceNeedsPrice(t *testing.T) {
	e := newEnv(t)
	owner := e.login("owner", "owner-pass-1")
	item := e.want(201, "POST", "/items", owner, map[string]any{"name": "شمش", "category": "bar", "karat": 24})
	cust := e.want(201, "POST", "/customers", owner, map[string]string{"name": "تأمین‌کننده", "kind": "supplier"})
	body := map[string]any{"kind": "purchase", "customer_id": num(cust, "id"), "lines": []map[string]any{{"item_id": num(item, "id"), "weight_mg": 1000}}}
	e.want(400, "POST", "/invoices", owner, body) // no price recorded yet
	body["lines"] = []map[string]any{{"item_id": num(item, "id"), "weight_mg": 1000, "unit_price": 130_000_000}}
	if inv := e.want(201, "POST", "/invoices", owner, body); num(inv, "total") != 130_000_000 {
		t.Fatalf("purchase with explicit price = %v", inv)
	}
}

// A sale just after midnight in Tehran is still the previous day in UTC (the
// database default); reports must group it by the Tehran day.
func TestSalesReportGroupsByTehranDay(t *testing.T) {
	e := newEnv(t)
	owner := e.login("owner", "owner-pass-1")
	cust := e.want(201, "POST", "/customers", owner, map[string]any{"name": "c"})
	pool, err := postgres.Connect(context.Background(), os.Getenv("TEST_DB_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if _, err := pool.Exec(context.Background(),
		`INSERT INTO invoices (kind, customer_id, vat_bps, gold_amount, wage_amount, profit_amount, vat_amount, total, created_at)
		 VALUES ('sale', $1, 0, 100, 0, 0, 0, 100, '2026-12-01 00:30:00+03:30')`, num(cust, "id")); err != nil {
		t.Fatal(err)
	}
	for _, group := range []string{"day", "month"} {
		out := e.want(200, "GET", "/reports/sales?from=2026-12-01&to=2026-12-01&group="+group, owner, nil)
		row := out["data"].([]any)[0].(map[string]any)
		period, err := time.Parse(time.RFC3339, row["period"].(string))
		if err != nil {
			t.Fatal(err)
		}
		if got := period.In(service.Tehran).Format("2006-01-02 15:04"); got != "2026-12-01 00:00" {
			t.Fatalf("%s period = %s, want 2026-12-01 00:00 Tehran", group, got)
		}
	}
}

func TestCheques(t *testing.T) {
	e := newEnv(t)
	owner, cashier := e.login("owner", "owner-pass-1"), e.login("cashier", "cashier-pass-1")
	item := e.want(201, "POST", "/items", owner, map[string]any{"name": "شمش", "category": "bar", "karat": 24})
	e.want(201, "POST", "/inventory/opening", owner, map[string]any{"item_id": num(item, "id"), "weight_mg": 10_000, "quantity": 10})
	cust := e.want(201, "POST", "/customers", owner, map[string]string{"name": "مشتری"})
	inv := e.want(201, "POST", "/invoices", owner, map[string]any{"kind": "sale", "customer_id": num(cust, "id"),
		"lines": []map[string]any{{"item_id": num(item, "id"), "weight_mg": 1000, "unit_price": 1_000}}})
	invPath, custPath := "/invoices/"+strconv.FormatInt(num(inv, "id"), 10), "/customers/"+strconv.FormatInt(num(cust, "id"), 10)

	body := func(extra map[string]any) map[string]any {
		b := map[string]any{"customer_id": num(cust, "id"), "invoice_id": num(inv, "id"), "direction": "receive", "method": "cheque", "amount": 500}
		for k, v := range extra {
			b[k] = v
		}
		return b
	}
	e.want(400, "POST", "/payments", cashier, body(nil))
	e.want(400, "POST", "/payments", cashier, body(map[string]any{"cheque_number": "1", "cheque_due_date": "2026-02-31"}))
	e.want(400, "POST", "/payments", cashier, body(map[string]any{"method": "cash", "cheque_number": "1"}))
	late := e.want(201, "POST", "/payments", cashier, body(map[string]any{"cheque_number": "2", "cheque_due_date": "2027-02-01"}))
	soon := e.want(201, "POST", "/payments", cashier, body(map[string]any{"cheque_number": "1", "cheque_bank": "ملت", "cheque_due_date": "2027-01-05"}))
	if soon["cheque_status"] != "pending" || soon["cheque_due_date"] != "2027-01-05" {
		t.Fatalf("cheque = %v", soon)
	}

	list := e.want(200, "GET", "/payments?cheque_status=pending", cashier, nil)["data"].([]any)
	if len(list) != 2 || num(list[0].(map[string]any), "id") != num(soon, "id") {
		t.Fatalf("pending cheques must come earliest due first: %v", list)
	}
	if l := e.want(200, "GET", "/payments?cheque_status=pending&cheque_due_to=2027-01-05", cashier, nil); num(l, "total") != 1 {
		t.Fatalf("due filter includes its last day only: %v", l)
	}
	if l := e.want(200, "GET", "/payments?cheque_status=pending&cheque_due_to=2027-01-04", cashier, nil); num(l, "total") != 0 {
		t.Fatalf("due filter: %v", l)
	}
	e.want(400, "GET", "/payments?cheque_status=nope", cashier, nil)

	check := func(paid, balance int64, entries int) {
		t.Helper()
		if got := num(e.want(200, "GET", invPath, owner, nil), "paid_amount"); got != paid {
			t.Fatalf("paid_amount = %d, want %d", got, paid)
		}
		led := e.want(200, "GET", custPath+"/ledger", owner, nil)
		if num(led, "balance_rial") != balance || len(led["entries"].([]any)) != entries {
			t.Fatalf("ledger = %v, want balance %d and %d entries", led, balance, entries)
		}
		if got := num(e.want(200, "GET", "/ledger/totals", owner, nil), "total_debt"); got != balance {
			t.Fatalf("total_debt = %d, want %d", got, balance)
		}
	}
	settle := func(p map[string]any) string { return "/payments/" + strconv.FormatInt(num(p, "id"), 10) + "/cheque" }
	check(1000, 0, 3)
	e.want(403, "POST", settle(soon), cashier, map[string]string{"status": "bounced"})
	e.want(400, "POST", settle(soon), owner, map[string]string{"status": "pending"})
	e.want(404, "POST", "/payments/999/cheque", owner, map[string]string{"status": "cleared"})
	e.want(200, "POST", settle(late), owner, map[string]string{"status": "cleared"})
	check(1000, 0, 3)
	e.want(200, "POST", settle(soon), owner, map[string]string{"status": "bounced"})
	check(500, 500, 4) // the debt is back, and the history shows why
	e.want(400, "POST", settle(soon), owner, map[string]string{"status": "cleared"})

	cash := e.want(201, "POST", "/payments", cashier, body(map[string]any{"method": "cash"}))
	check(1000, 0, 5)
	e.want(400, "POST", settle(cash), owner, map[string]string{"status": "cleared"})
}

func TestDemoData(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	pool, err := postgres.Connect(ctx, os.Getenv("TEST_DB_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if _, err := pool.Exec(ctx, `DELETE FROM users WHERE username = 'cashier'`); err != nil {
		t.Fatal(err)
	}
	seed := func() error {
		return demo.Seed(ctx, pool, service.Config{JWTSecret: "test-secret-0123456789", VATBps: 1000}, "cashier-pass-1")
	}
	if err := seed(); err != nil {
		t.Fatal(err)
	}
	if err := seed(); !errors.Is(err, demo.ErrNotEmpty) {
		t.Fatalf("second seed: %v, want ErrNotEmpty", err)
	}

	owner := e.login("owner", "owner-pass-1")
	now := time.Now().In(service.Tehran)
	day := func(n int) string { return now.AddDate(0, 0, n).Format(time.DateOnly) }
	months := e.want(200, "GET", "/reports/sales?group=month&from="+day(-120)+"&to="+day(0), owner, nil)["data"].([]any)
	if len(months) < 4 {
		t.Fatalf("sales cover %d months, want at least 4", len(months))
	}
	if l := e.want(200, "GET", "/payments?cheque_status=pending&cheque_due_to="+day(7), owner, nil); num(l, "total") < 3 {
		t.Fatalf("cheques due this week: %v", l)
	}
	if l := e.want(200, "GET", "/payments?cheque_status=bounced", owner, nil); num(l, "total") < 1 {
		t.Fatalf("bounced cheques: %v", l)
	}
	for _, table := range []string{"invoices", "payments", "gold_prices", "inventory_movements"} {
		var today int
		if err := pool.QueryRow(ctx, `SELECT count(*) FROM `+table+` WHERE created_at > now() - interval '1 minute'`).Scan(&today); err != nil {
			t.Fatal(err)
		}
		if today != 0 {
			t.Fatalf("%d rows of %s were not moved into the past", today, table)
		}
	}
}
