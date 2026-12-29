package handler

import (
	"context"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
)

// Pinger reports whether the database is reachable.
type Pinger interface {
	Ping(ctx context.Context) error
}

// API holds what the handlers share.
type API struct {
	log *slog.Logger
	svc *service.Services
}

// NewRouter wires routes and the middleware chain (outermost first: request-id, recover, log, CORS).
// corsOrigin is the allowed browser origin ("*" for any).
func NewRouter(log *slog.Logger, db Pinger, svc *service.Services, corsOrigin string) http.Handler {
	a := &API{log: log, svc: svc}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", health(log, db))
	mux.HandleFunc("GET /docs", docsPage)
	mux.HandleFunc("GET /openapi.yaml", openAPISpec)

	mux.HandleFunc("POST /auth/login", a.login)
	mux.HandleFunc("POST /auth/signup", a.signup)
	mux.HandleFunc("GET /auth/me", a.authed(a.me))
	mux.HandleFunc("POST /users", a.ownerOnly(a.createUser))
	mux.HandleFunc("GET /users", a.ownerOnly(a.listUsers))

	mux.HandleFunc("POST /customers", a.authed(a.createCustomer))
	mux.HandleFunc("GET /customers", a.authed(a.listCustomers))
	mux.HandleFunc("GET /customers/{id}", a.authed(a.getCustomer))
	mux.HandleFunc("PUT /customers/{id}", a.authed(a.updateCustomer))
	mux.HandleFunc("DELETE /customers/{id}", a.ownerOnly(a.deleteCustomer))
	mux.HandleFunc("GET /customers/{id}/ledger", a.authed(a.customerLedger))

	mux.HandleFunc("POST /items", a.ownerOnly(a.createItem))
	mux.HandleFunc("GET /items", a.authed(a.listItems))
	mux.HandleFunc("GET /items/{id}", a.authed(a.getItem))
	mux.HandleFunc("PUT /items/{id}", a.ownerOnly(a.updateItem))
	mux.HandleFunc("DELETE /items/{id}", a.ownerOnly(a.deleteItem))

	mux.HandleFunc("POST /prices", a.ownerOnly(a.createPrice))
	mux.HandleFunc("POST /prices/market", a.ownerOnly(a.marketPrice))
	mux.HandleFunc("GET /prices/auto", a.authed(a.autoPrice))
	mux.HandleFunc("PUT /prices/auto", a.ownerOnly(a.setAutoPrice))
	mux.HandleFunc("GET /prices", a.authed(a.priceHistory))
	mux.HandleFunc("GET /prices/latest", a.authed(a.latestPrice))

	mux.HandleFunc("GET /inventory", a.authed(a.listStock))
	mux.HandleFunc("GET /inventory/movements", a.authed(a.listMovements))
	mux.HandleFunc("POST /inventory/opening", a.ownerOnly(a.openingStock))

	mux.HandleFunc("POST /invoices", a.authed(a.createInvoice))
	mux.HandleFunc("GET /invoices", a.authed(a.listInvoices))
	mux.HandleFunc("GET /invoices/{id}", a.authed(a.getInvoice))

	mux.HandleFunc("POST /payments", a.authed(a.createPayment))
	mux.HandleFunc("GET /payments", a.authed(a.listPayments))
	mux.HandleFunc("GET /payments/{id}", a.authed(a.getPayment))
	mux.HandleFunc("POST /payments/{id}/cheque", a.ownerOnly(a.settleCheque))

	mux.HandleFunc("POST /expenses", a.ownerOnly(a.createExpense))
	mux.HandleFunc("GET /expenses", a.ownerOnly(a.listExpenses))
	mux.HandleFunc("DELETE /expenses/{id}", a.ownerOnly(a.deleteExpense))

	mux.HandleFunc("GET /ledger/totals", a.ownerOnly(a.ledgerTotals))

	mux.HandleFunc("GET /reports/sales", a.ownerOnly(a.salesReport))
	mux.HandleFunc("GET /reports/profit-loss", a.ownerOnly(a.profitLossReport))
	mux.HandleFunc("GET /reports/inventory", a.ownerOnly(a.inventoryReport))
	mux.HandleFunc("GET /reports/balances", a.ownerOnly(a.balancesReport))

	return RequestID(Recover(log)(Logger(log)(CORS(corsOrigin)(jsonErrors(mux)))))
}

// CORS lets a browser app on another origin call the API. Auth uses Bearer
// tokens, not cookies, so "*" is safe for development.
func CORS(origin string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			h := w.Header()
			h.Set("Access-Control-Allow-Origin", origin)
			h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Request-ID")
			h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			h.Set("Access-Control-Expose-Headers", "X-Request-ID, Content-Disposition")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// jsonErrors rewrites the mux's plain-text 404/405 into the standard JSON error.
func jsonErrors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		next.ServeHTTP(&errorWriter{ResponseWriter: w}, r)
	})
}

type errorWriter struct {
	http.ResponseWriter
	swallow bool
}

func (e *errorWriter) WriteHeader(code int) {
	if code >= 400 && strings.HasPrefix(e.Header().Get("Content-Type"), "text/plain") {
		e.swallow = true
		e.Header().Del("Content-Length")
		text := http.StatusText(code)
		WriteError(e.ResponseWriter, code, strings.ReplaceAll(strings.ToLower(text), " ", "_"), text)
		return
	}
	e.ResponseWriter.WriteHeader(code)
}

func (e *errorWriter) Write(b []byte) (int, error) {
	if e.swallow {
		return len(b), nil
	}
	return e.ResponseWriter.Write(b)
}

func health(log *slog.Logger, db Pinger) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := db.Ping(ctx); err != nil {
			log.Error("health: database ping failed", "request_id", RequestIDFrom(r.Context()), "err", err)
			WriteJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "degraded", "service": "zarsanj", "database": "down"})
			return
		}
		WriteJSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "zarsanj", "database": "ok"})
	}
}
