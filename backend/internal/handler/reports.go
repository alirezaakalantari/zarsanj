package handler

import (
	"encoding/csv"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
)

// reportRange reads inclusive from/to dates; the default is the current month so far.
func reportRange(w http.ResponseWriter, r *http.Request) (service.Range, bool) {
	from, to, ok := dateRange(w, r)
	if !ok {
		return service.Range{}, false
	}
	now := time.Now().In(service.Tehran)
	if from == nil {
		f := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, service.Tehran)
		from = &f
	}
	if to == nil {
		t := time.Date(now.Year(), now.Month(), now.Day()+1, 0, 0, 0, 0, service.Tehran)
		to = &t
	}
	return service.Range{From: *from, To: *to}, true
}

// writeCSV sends rows as a download. The BOM makes Excel read the UTF-8 (Persian) text correctly.
func writeCSV(w http.ResponseWriter, name string, rows [][]string) {
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="`+name+`.csv"`)
	_, _ = w.Write([]byte("\xef\xbb\xbf"))
	cw := csv.NewWriter(w)
	_ = cw.WriteAll(rows)
}

// csvText stops Excel from running user-entered text as a formula.
func csvText(s string) string {
	if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
		return "'" + s
	}
	return s
}

func i64(n int64) string { return strconv.FormatInt(n, 10) }

func (a *API) salesReport(w http.ResponseWriter, r *http.Request) {
	rg, ok := reportRange(w, r)
	if !ok {
		return
	}
	rows, err := a.svc.Reports.Sales(r.Context(), rg, r.URL.Query().Get("group"))
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	if r.URL.Query().Get("format") == "csv" {
		out := [][]string{{"period", "invoice_count", "sales_total", "returns_total", "net_total"}}
		for _, s := range rows {
			out = append(out, []string{s.Period.In(service.Tehran).Format("2006-01-02"), i64(s.InvoiceCount), i64(s.SalesTotal), i64(s.ReturnsTotal), i64(s.NetTotal)})
		}
		writeCSV(w, "sales", out)
		return
	}
	WriteJSON(w, http.StatusOK, map[string]any{"data": rows})
}

func (a *API) profitLossReport(w http.ResponseWriter, r *http.Request) {
	rg, ok := reportRange(w, r)
	if !ok {
		return
	}
	p, err := a.svc.Reports.ProfitLoss(r.Context(), rg)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, p)
}

func (a *API) inventoryReport(w http.ResponseWriter, r *http.Request) {
	rep, err := a.svc.Reports.Inventory(r.Context())
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, rep)
}

func (a *API) balancesReport(w http.ResponseWriter, r *http.Request) {
	t, err := a.svc.Reports.Balances(r.Context())
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	if r.URL.Query().Get("format") == "csv" {
		out := [][]string{{"customer_id", "name", "mobile", "balance_rial"}}
		for _, b := range append(t.Debtors, t.Creditors...) {
			out = append(out, []string{i64(b.CustomerID), csvText(b.Name), csvText(b.Mobile), i64(b.BalanceRial)})
		}
		writeCSV(w, "balances", out)
		return
	}
	WriteJSON(w, http.StatusOK, t)
}
