package handler

import (
	"net/http"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
)

func (a *API) createInvoice(w http.ResponseWriter, r *http.Request) {
	var in model.InvoiceInput
	if !decode(w, r, &in) {
		return
	}
	inv, err := a.svc.Invoices.Create(r.Context(), in, claimsFrom(r.Context()).UserID)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusCreated, inv)
}

func (a *API) getInvoice(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	inv, err := a.svc.Invoices.Get(r.Context(), id)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, inv)
}

func (a *API) listInvoices(w http.ResponseWriter, r *http.Request) {
	p, ok := pageQuery(w, r)
	if !ok {
		return
	}
	cust, ok := intQuery(w, r, "customer_id")
	if !ok {
		return
	}
	from, to, ok := dateRange(w, r)
	if !ok {
		return
	}
	list, total, err := a.svc.Invoices.List(r.Context(),
		repository.InvoiceFilter{CustomerID: cust, Kind: r.URL.Query().Get("kind"), From: from, To: to}, p)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	writeList(w, list, total, p)
}

func (a *API) createPayment(w http.ResponseWriter, r *http.Request) {
	var in model.PaymentInput
	if !decode(w, r, &in) {
		return
	}
	p, err := a.svc.Payments.Create(r.Context(), in, claimsFrom(r.Context()).UserID)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusCreated, p)
}

func (a *API) getPayment(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	p, err := a.svc.Payments.Get(r.Context(), id)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, p)
}

func (a *API) settleCheque(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in struct {
		Status string `json:"status"`
	}
	if !decode(w, r, &in) {
		return
	}
	p, err := a.svc.Payments.SettleCheque(r.Context(), id, in.Status)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, p)
}

func (a *API) listPayments(w http.ResponseWriter, r *http.Request) {
	p, ok := pageQuery(w, r)
	if !ok {
		return
	}
	cust, ok := intQuery(w, r, "customer_id")
	if !ok {
		return
	}
	inv, ok := intQuery(w, r, "invoice_id")
	if !ok {
		return
	}
	from, to, ok := dateRange(w, r)
	if !ok {
		return
	}
	dueTo, ok := dateQuery(w, r, "cheque_due_to")
	if !ok {
		return
	}
	if dueTo != nil {
		next := dueTo.AddDate(0, 0, 1)
		dueTo = &next
	}
	list, total, err := a.svc.Payments.List(r.Context(), repository.PaymentFilter{CustomerID: cust, InvoiceID: inv, From: from, To: to,
		ChequeStatus: r.URL.Query().Get("cheque_status"), ChequeDueTo: dueTo}, p)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	writeList(w, list, total, p)
}
