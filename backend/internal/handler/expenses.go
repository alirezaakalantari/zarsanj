package handler

import (
	"net/http"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

func (a *API) createExpense(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Category string `json:"category"`
		Amount   int64  `json:"amount"`
		SpentOn  string `json:"spent_on"`
		Notes    string `json:"notes"`
	}
	if !decode(w, r, &in) {
		return
	}
	e, err := a.svc.Expenses.Create(r.Context(),
		model.Expense{Category: in.Category, Amount: in.Amount, SpentOn: in.SpentOn, Notes: in.Notes}, claimsFrom(r.Context()).UserID)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusCreated, e)
}

func (a *API) listExpenses(w http.ResponseWriter, r *http.Request) {
	p, ok := pageQuery(w, r)
	if !ok {
		return
	}
	from, to, ok := dateRange(w, r)
	if !ok {
		return
	}
	list, total, err := a.svc.Expenses.List(r.Context(), from, to, p)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	writeList(w, list, total, p)
}

func (a *API) deleteExpense(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	if err := a.svc.Expenses.Delete(r.Context(), id); err != nil {
		fail(a.log, w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
