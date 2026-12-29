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
	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/platform/postgres"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
)

// These tests run the whole stack (handlers, services, repositories) against a real
// PostgreSQL database. Set TEST_DB_URL to a throwaway database; its tables are emptied.

var (
	marketBody  string
	marketCalls int
)

type testEnv struct {
	svc *service.Services
	t   *testing.T
	h   http.Handler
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
	if _, err := pool.Exec(ctx, `TRUNCATE shops, users, customers, items, gold_prices, inventory_movements, invoices, invoice_lines, payments, expenses RESTART IDENTITY CASCADE`); err != nil {
		t.Fatal(err)
	}
	// Stands in for tgju.org; tests must not depend on the internet.
	market := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if marketCalls++; marketCalls == 1 || r.URL.Query().Get("_") == "" { // first call dropped, cached answers refused
			w.WriteHeader(http.StatusBadGateway)
			return
		}
		_, _ = w.Write([]byte(marketBody))
	}))
	t.Cleanup(market.Close)
	marketCalls = 0
	marketBody = `{"data":[["246,285,000","245,037,000","247,714,000","247,047,000","745000","0.3%","2026/12/28","1405/10/07"]]}`
	svc := service.New(pool, service.Config{JWTSecret: "test-secret-0123456789", VATBps: 1000, MarketURL: market.URL})
	_, owner, err := svc.Auth.Signup(ctx, "shop one", "owner", "owner", "owner-pass-1")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Auth.CreateUser(repository.WithShop(ctx, owner.ShopID), "cashier", "cashier", "cashier-pass-1", "cashier"); err != nil {
		t.Fatal(err)
	}
	return &testEnv{svc: svc, t: t, h: NewRouter(discard, repository.NewHealthRepository(pool), svc, "*")}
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
	e.want(403, "GET", "/users", cashier, nil)
	users := e.want(200, "GET", "/users", owner, nil)["data"].([]any)
	if len(users) != 3 {
		t.Fatalf("users = %v", users)
	}
	for _, u := range users {
		if _, leaked := u.(map[string]any)["password_hash"]; leaked {
			t.Fatal("password hash leaked")
		}
	}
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
		`INSERT INTO invoices (kind, customer_id, vat_bps, gold_amount, wage_amount, profit_amount, vat_amount, total, created_at, shop_id, number)
		 VALUES ('sale', $1, 0, 100, 0, 0, 0, 100, '2026-12-01 00:30:00+03:30', 1, 1)`, num(cust, "id")); err != nil {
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

func TestExpenses(t *testing.T) {
	e := newEnv(t)
	owner, cashier := e.login("owner", "owner-pass-1"), e.login("cashier", "cashier-pass-1")
	body := func(category string, amount int64, day string) map[string]any {
		return map[string]any{"category": category, "amount": amount, "spent_on": day, "notes": "x"}
	}
	e.want(403, "POST", "/expenses", cashier, body("rent", 100, "2026-12-01"))
	e.want(403, "GET", "/expenses", cashier, nil)
	e.want(400, "POST", "/expenses", owner, body("party", 100, "2026-12-01"))
	e.want(400, "POST", "/expenses", owner, body("rent", 0, "2026-12-01"))
	e.want(400, "POST", "/expenses", owner, body("rent", 100, "2026-02-31"))
	first := e.want(201, "POST", "/expenses", owner, body("rent", 100, "2026-12-01"))
	if first["spent_on"] != "2026-12-01" {
		t.Fatalf("expense = %v", first)
	}
	e.want(201, "POST", "/expenses", owner, body("salary", 20, "2026-12-31"))
	e.want(201, "POST", "/expenses", owner, body("other", 3, "2027-01-01"))

	// Both ends of the range count, in Tehran days.
	const december = "?from=2026-12-01&to=2026-12-31"
	list := e.want(200, "GET", "/expenses"+december, owner, nil)
	if num(list, "total") != 2 || list["data"].([]any)[0].(map[string]any)["category"] != "salary" {
		t.Fatalf("december expenses = %v", list)
	}
	if l := e.want(200, "GET", "/expenses", owner, nil); num(l, "total") != 3 {
		t.Fatalf("all expenses = %v", l)
	}
	pl := e.want(200, "GET", "/reports/profit-loss"+december, owner, nil)
	if num(pl, "expenses_total") != 120 || num(pl, "net_margin") != 0 || num(pl, "net_profit") != -120 {
		t.Fatalf("profit-loss = %v", pl)
	}

	path := "/expenses/" + strconv.FormatInt(num(first, "id"), 10)
	e.want(403, "DELETE", path, cashier, nil)
	e.want(204, "DELETE", path, owner, nil)
	e.want(404, "DELETE", path, owner, nil)
	if pl := e.want(200, "GET", "/reports/profit-loss"+december, owner, nil); num(pl, "net_profit") != -20 {
		t.Fatalf("profit-loss after delete = %v", pl)
	}
}

func TestOpeningBalanceAndCreditLimit(t *testing.T) {
	e := newEnv(t)
	owner, cashier := e.login("owner", "owner-pass-1"), e.login("cashier", "cashier-pass-1")
	e.want(403, "POST", "/customers", cashier, map[string]any{"name": "x", "opening_balance": 1})
	e.want(403, "POST", "/customers", cashier, map[string]any{"name": "x", "credit_limit": 1})
	e.want(400, "POST", "/customers", owner, map[string]any{"name": "x", "credit_limit": -1})
	e.want(400, "POST", "/customers", owner, map[string]any{"name": "x", "opening_balance": int64(10_000_000_000_000_001)})
	debtor := e.want(201, "POST", "/customers", owner, map[string]any{"name": "بدهکار", "opening_balance": 700, "credit_limit": 1000})
	e.want(201, "POST", "/customers", owner, map[string]any{"name": "بستانکار", "opening_balance": -300})
	path := "/customers/" + strconv.FormatInt(num(debtor, "id"), 10)

	// A payment dated before the customer was added still comes after the opening row.
	e.want(201, "POST", "/payments", cashier, map[string]any{"customer_id": num(debtor, "id"), "direction": "receive",
		"method": "cash", "amount": 200, "paid_at": "2020-01-01T12:00:00Z"})
	led := e.want(200, "GET", path+"/ledger", cashier, nil)
	rows := led["entries"].([]any)
	if num(led, "balance_rial") != 500 || len(rows) != 2 || rows[0].(map[string]any)["type"] != "opening" {
		t.Fatalf("ledger = %v", led)
	}
	if tot := e.want(200, "GET", "/ledger/totals", owner, nil); num(tot, "total_debt") != 500 || num(tot, "total_credit") != 300 {
		t.Fatalf("totals = %v", tot)
	}

	// A cashier can fix a phone number, but not touch or lose the money terms.
	e.want(403, "PUT", path, cashier, map[string]any{"name": "بدهکار", "credit_limit": 5000})
	if c := e.want(200, "PUT", path, cashier, map[string]any{"name": "بدهکار", "mobile": "09121234567"}); num(c, "opening_balance") != 700 || num(c, "credit_limit") != 1000 {
		t.Fatalf("cashier edit changed the terms: %v", c)
	}
	if c := e.want(200, "PUT", path, owner, map[string]any{"name": "بدهکار", "opening_balance": 0, "credit_limit": 0}); num(c, "opening_balance") != 0 || num(c, "credit_limit") != 0 {
		t.Fatalf("owner edit: %v", c)
	}

	// Deleting a customer must not erase an old debt.
	other := e.want(201, "POST", "/customers", owner, map[string]any{"name": "حذف", "opening_balance": 5})
	otherPath := "/customers/" + strconv.FormatInt(num(other, "id"), 10)
	e.want(409, "DELETE", otherPath, owner, nil)
	e.want(200, "PUT", otherPath, owner, map[string]any{"name": "حذف", "opening_balance": 0})
	e.want(204, "DELETE", otherPath, owner, nil)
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
	pl := e.want(200, "GET", "/reports/profit-loss?from="+day(-120)+"&to="+day(0), owner, nil)
	if num(pl, "expenses_total") <= 0 || num(pl, "net_profit") <= 0 {
		t.Fatalf("the demo shop must have costs and still make a profit: %v", pl)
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

func TestSignupAndShopsAreSeparate(t *testing.T) {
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
	if err := demo.Seed(ctx, pool, service.Config{JWTSecret: "test-secret-0123456789", VATBps: 1000}, "cashier-pass-1"); err != nil {
		t.Fatal(err)
	}

	form := map[string]string{"shop_name": "shop two", "name": "Two", "username": "Second", "password": "password-2"}
	with := func(key, value string) map[string]string {
		out := map[string]string{}
		for k, v := range form {
			out[k] = v
		}
		out[key] = value
		return out
	}
	e.want(400, "POST", "/auth/signup", "", with("shop_name", " "))
	e.want(400, "POST", "/auth/signup", "", with("password", "short"))
	e.want(400, "POST", "/auth/signup", "", with("username", "owner")) // taken in another shop
	out := e.want(201, "POST", "/auth/signup", "", form)
	user := out["user"].(map[string]any)
	if user["role"] != "owner" || user["shop_name"] != "shop two" || user["username"] != "second" {
		t.Fatalf("user = %v", user)
	}
	var shops int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM shops`).Scan(&shops); err != nil || shops != 2 {
		t.Fatalf("shops = %d (%v): a refused signup must leave nothing behind", shops, err)
	}
	one, two := e.login("owner", "owner-pass-1"), out["token"].(string)

	// The new shop starts empty, although shop one is full.
	for _, path := range []string{"/customers", "/items", "/prices", "/inventory/movements", "/invoices", "/payments", "/expenses"} {
		if l := e.want(200, "GET", path, one, nil); num(l, "total") == 0 {
			t.Fatalf("shop one: %s is empty, the test proves nothing", path)
		}
		if l := e.want(200, "GET", path, two, nil); num(l, "total") != 0 || len(l["data"].([]any)) != 0 {
			t.Fatalf("shop two sees %s of shop one: %v", path, l)
		}
	}
	e.want(404, "GET", "/prices/latest", two, nil)
	if l := e.want(200, "GET", "/inventory", two, nil)["data"].([]any); len(l) != 0 {
		t.Fatalf("inventory = %v", l)
	}
	if l := e.want(200, "GET", "/users", two, nil)["data"].([]any); len(l) != 1 {
		t.Fatalf("users = %v", l)
	}
	if l := e.want(200, "GET", "/reports/inventory", two, nil); num(l, "total_weight_mg") != 0 {
		t.Fatalf("stock report = %v", l)
	}
	for _, path := range []string{"/ledger/totals", "/reports/balances"} {
		if l := e.want(200, "GET", path, two, nil); num(l, "total_debt") != 0 || num(l, "total_credit") != 0 {
			t.Fatalf("%s = %v", path, l)
		}
	}
	now := time.Now().In(service.Tehran)
	span := "?from=" + now.AddDate(0, 0, -200).Format(time.DateOnly) + "&to=" + now.Format(time.DateOnly)
	if l := e.want(200, "GET", "/reports/sales"+span, two, nil)["data"].([]any); len(l) != 0 {
		t.Fatalf("sales = %v", l)
	}
	for key, v := range e.want(200, "GET", "/reports/profit-loss"+span, two, nil) {
		if v.(float64) != 0 {
			t.Fatalf("profit-loss %s = %v", key, v)
		}
	}

	// Knowing an id of the other shop does not help.
	var cheque int64
	if err := pool.QueryRow(ctx, `SELECT id FROM payments WHERE cheque_status = 'pending' LIMIT 1`).Scan(&cheque); err != nil {
		t.Fatal(err)
	}
	customer := map[string]string{"name": "stolen", "kind": "customer"}
	item := map[string]any{"name": "ring", "category": "jewelry", "karat": 18, "weight_mg": 1000, "code": "R-101"}
	for _, path := range []string{"/customers/1", "/customers/1/ledger", "/items/1", "/invoices/1", "/payments/1"} {
		e.want(200, "GET", path, one, nil)
		e.want(404, "GET", path, two, nil)
	}
	e.want(404, "PUT", "/customers/1", two, customer)
	e.want(404, "PUT", "/items/1", two, item)
	for _, path := range []string{"/customers/1", "/items/1", "/expenses/1"} {
		e.want(404, "DELETE", path, two, nil)
	}
	e.want(404, "POST", "/payments/"+strconv.FormatInt(cheque, 10)+"/cheque", two, map[string]string{"status": "cleared"})
	e.want(400, "POST", "/inventory/opening", two, map[string]any{"item_id": 1, "weight_mg": 1000, "quantity": 1})
	e.want(400, "POST", "/payments", two, map[string]any{"customer_id": 1, "direction": "receive", "method": "cash", "amount": 5})
	line := func(itemID any) []map[string]any {
		return []map[string]any{{"item_id": itemID, "quantity": 1, "unit_price": 1000}}
	}
	e.want(400, "POST", "/invoices", two, map[string]any{"kind": "purchase", "customer_id": 1, "lines": line(1)})

	// Shop two works on its own: same item code, and invoice numbers from 1.
	c2 := e.want(201, "POST", "/customers", two, customer)["id"]
	i2 := e.want(201, "POST", "/items", two, item)["id"]
	e.want(400, "POST", "/invoices", two, map[string]any{"kind": "purchase", "customer_id": c2, "lines": line(1)})
	for want := int64(1); want <= 2; want++ {
		inv := e.want(201, "POST", "/invoices", two, map[string]any{"kind": "purchase", "customer_id": c2, "lines": line(i2)})
		if num(inv, "number") != want {
			t.Fatalf("invoice number = %v, want %d", inv["number"], want)
		}
	}
	e.want(400, "POST", "/payments", two, map[string]any{"customer_id": c2, "invoice_id": 1, "direction": "receive", "method": "cash", "amount": 5})

	// Last line of defence: the database refuses a link between shops.
	if _, err := pool.Exec(ctx, `UPDATE invoices SET customer_id = 1 WHERE shop_id <> 1`); err == nil {
		t.Fatal("an invoice of shop two may point at a customer of shop one")
	}
}

func TestAutomaticPrice(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	pool, err := postgres.Connect(ctx, os.Getenv("TEST_DB_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	one := e.login("owner", "owner-pass-1")
	two := e.want(201, "POST", "/auth/signup", "", map[string]string{"shop_name": "b", "name": "b", "username": "bbb", "password": "password-2"})["token"].(string)
	update := func(want int64) {
		t.Helper()
		if n, err := e.svc.Prices.UpdateAll(ctx); err != nil || n != want {
			t.Fatalf("updated %d shops (%v), want %d", n, err, want)
		}
	}
	latest := func(tok string, want int64) {
		t.Helper()
		if p := e.want(200, "GET", "/prices/latest", tok, nil); num(p, "price18_per_gram") != want {
			t.Fatalf("latest = %v, want %d", p, want)
		}
	}
	update(2)
	latest(one, 247_047_000)
	latest(two, 247_047_000)
	update(0) // same price: no new rows

	auto := func(tok string, want bool) {
		t.Helper()
		if m := e.want(200, "GET", "/prices/auto", tok, nil); m["enabled"] != want {
			t.Fatalf("automatic mode = %v, want %v", m, want)
		}
	}
	auto(one, true)

	// Typing a price switches that shop, and only that one, to manual.
	e.want(201, "POST", "/prices", one, map[string]int64{"price18_per_gram": 250_000_000})
	marketBody = strings.ReplaceAll(marketBody, "247,047,000", "247,500,000")
	update(1)
	latest(one, 250_000_000)
	latest(two, 247_500_000)
	auto(one, false)
	auto(two, true)

	// The next day: a manual shop keeps its price, an automatic one gets a fresh row.
	if _, err := pool.Exec(ctx, `UPDATE gold_prices SET created_at = created_at - interval '1 day'`); err != nil {
		t.Fatal(err)
	}
	update(1)
	latest(one, 250_000_000)

	// Back to automatic takes the market price at once.
	e.want(403, "PUT", "/prices/auto", e.login("cashier", "cashier-pass-1"), map[string]bool{"enabled": true})
	e.want(400, "PUT", "/prices/auto", one, map[string]any{})
	e.want(200, "PUT", "/prices/auto", one, map[string]bool{"enabled": true})
	latest(one, 247_500_000)
	auto(one, true)

	marketBody = `broken`
	e.want(200, "PUT", "/prices/auto", one, map[string]bool{"enabled": true}) // retried later
	if n, err := e.svc.Prices.UpdateAll(ctx); !errors.Is(err, model.ErrMarket) || n != 0 {
		t.Fatalf("broken market: %d, %v", n, err)
	}
}

func TestMarketPrice(t *testing.T) {
	e := newEnv(t)
	owner := e.login("owner", "owner-pass-1")
	e.want(403, "POST", "/prices/market", e.login("cashier", "cashier-pass-1"), nil)
	if p := e.want(201, "POST", "/prices/market", owner, nil); num(p, "price18_per_gram") != 247_047_000 || p["source"] != "tgju.org 2026-12-28" {
		t.Fatalf("price = %v", p)
	}
	for _, body := range []string{
		``, `<html>`, `{"data":[]}`, `{"data":[["1","2"]]}`,
		`{"data":[["1","5","9","77","0","0","2026/12/28","x"]]}`, // close above the day's high
		`{"data":[["1","0","9","0","0","0","2026/12/28","x"]]}`,
		`{"data":[["1","5","9","7","0","0","today","x"]]}`,
	} {
		marketBody = body
		e.want(502, "POST", "/prices/market", owner, nil)
	}
	if l := e.want(200, "GET", "/prices", owner, nil); num(l, "total") != 1 {
		t.Fatalf("a bad answer must not be stored: %v", l)
	}
}
