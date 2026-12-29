package handler

import (
	"net/http"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

// customerBody is the writable part of a customer.
type customerBody struct {
	Name       string `json:"name"`
	Mobile     string `json:"mobile"`
	NationalID string `json:"national_id"`
	Address    string `json:"address"`
	Notes      string `json:"notes"`
	Kind       string `json:"kind"`
	// Owner only. When missing, an update keeps the stored value.
	OpeningBalance *int64 `json:"opening_balance"`
	CreditLimit    *int64 `json:"credit_limit"`
}

// allowed reports whether this user may set the money terms present in the body.
func (b customerBody) allowed(r *http.Request) bool {
	return (b.OpeningBalance == nil && b.CreditLimit == nil) || claimsFrom(r.Context()).Role == model.RoleOwner
}

func (b customerBody) model(id int64) model.Customer {
	return model.Customer{ID: id, Name: b.Name, Mobile: b.Mobile, NationalID: b.NationalID, Address: b.Address, Notes: b.Notes, Kind: b.Kind}
}

func (a *API) createCustomer(w http.ResponseWriter, r *http.Request) {
	var in customerBody
	if !decode(w, r, &in) {
		return
	}
	if !in.allowed(r) {
		fail(a.log, w, r, model.ErrForbidden)
		return
	}
	body := in.model(0)
	if in.OpeningBalance != nil {
		body.OpeningBalance = *in.OpeningBalance
	}
	if in.CreditLimit != nil {
		body.CreditLimit = *in.CreditLimit
	}
	c, err := a.svc.Customers.Create(r.Context(), body)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusCreated, c)
}

func (a *API) listCustomers(w http.ResponseWriter, r *http.Request) {
	p, ok := pageQuery(w, r)
	if !ok {
		return
	}
	q := r.URL.Query()
	list, total, err := a.svc.Customers.List(r.Context(), q.Get("q"), q.Get("kind"), p)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	writeList(w, list, total, p)
}

func (a *API) getCustomer(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	c, err := a.svc.Customers.Get(r.Context(), id)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, c)
}

func (a *API) updateCustomer(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in customerBody
	if !decode(w, r, &in) {
		return
	}
	if !in.allowed(r) {
		fail(a.log, w, r, model.ErrForbidden)
		return
	}
	c, err := a.svc.Customers.Update(r.Context(), in.model(id), in.OpeningBalance, in.CreditLimit)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, c)
}

func (a *API) deleteCustomer(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	if err := a.svc.Customers.Delete(r.Context(), id); err != nil {
		fail(a.log, w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) customerLedger(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	l, err := a.svc.Ledger.Customer(r.Context(), id)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, l)
}

func (a *API) ledgerTotals(w http.ResponseWriter, r *http.Request) {
	t, err := a.svc.Ledger.Totals(r.Context())
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, t)
}
