package handler

import (
	"net/http"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
)

// itemBody is the writable part of an item.
type itemBody struct {
	Name      string  `json:"name"`
	Category  string  `json:"category"`
	Karat     int     `json:"karat"`
	WeightMg  int64   `json:"weight_mg"`
	WageType  string  `json:"wage_type"`
	WageValue int64   `json:"wage_value"`
	Code      *string `json:"code"`
}

func (b itemBody) model(id int64) model.Item {
	return model.Item{ID: id, Name: b.Name, Category: b.Category, Karat: b.Karat, WeightMg: b.WeightMg,
		WageType: b.WageType, WageValue: b.WageValue, Code: b.Code}
}

func (a *API) createItem(w http.ResponseWriter, r *http.Request) {
	var in itemBody
	if !decode(w, r, &in) {
		return
	}
	i, err := a.svc.Items.Create(r.Context(), in.model(0))
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusCreated, i)
}

func (a *API) listItems(w http.ResponseWriter, r *http.Request) {
	p, ok := pageQuery(w, r)
	if !ok {
		return
	}
	karat, ok := intQuery(w, r, "karat")
	if !ok {
		return
	}
	q := r.URL.Query()
	list, total, err := a.svc.Items.List(r.Context(), repository.ItemFilter{Search: q.Get("q"), Category: q.Get("category"), Karat: int(karat)}, p)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	writeList(w, list, total, p)
}

func (a *API) getItem(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	i, err := a.svc.Items.Get(r.Context(), id)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, i)
}

func (a *API) updateItem(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in itemBody
	if !decode(w, r, &in) {
		return
	}
	i, err := a.svc.Items.Update(r.Context(), in.model(id))
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, i)
}

func (a *API) deleteItem(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	if err := a.svc.Items.Delete(r.Context(), id); err != nil {
		fail(a.log, w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) createPrice(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Price18PerGram int64 `json:"price18_per_gram"`
	}
	if !decode(w, r, &in) {
		return
	}
	p, err := a.svc.Prices.Create(r.Context(), in.Price18PerGram, claimsFrom(r.Context()).UserID)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusCreated, p)
}

func (a *API) marketPrice(w http.ResponseWriter, r *http.Request) {
	p, err := a.svc.Prices.Market(r.Context(), claimsFrom(r.Context()).UserID)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusCreated, p)
}

func (a *API) autoPrice(w http.ResponseWriter, r *http.Request) {
	on, err := a.svc.Prices.Auto(r.Context())
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, map[string]bool{"enabled": on})
}

func (a *API) setAutoPrice(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Enabled *bool `json:"enabled"`
	}
	if !decode(w, r, &in) {
		return
	}
	if in.Enabled == nil {
		badRequest(w, "enabled is required")
		return
	}
	if err := a.svc.Prices.SetAuto(r.Context(), *in.Enabled); err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, map[string]bool{"enabled": *in.Enabled})
}

func (a *API) latestPrice(w http.ResponseWriter, r *http.Request) {
	p, err := a.svc.Prices.Latest(r.Context())
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, p)
}

func (a *API) priceHistory(w http.ResponseWriter, r *http.Request) {
	p, ok := pageQuery(w, r)
	if !ok {
		return
	}
	list, total, err := a.svc.Prices.History(r.Context(), p)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	writeList(w, list, total, p)
}

func (a *API) listStock(w http.ResponseWriter, r *http.Request) {
	karat, ok := intQuery(w, r, "karat")
	if !ok {
		return
	}
	list, err := a.svc.Inventory.List(r.Context(), r.URL.Query().Get("category"), int(karat))
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, map[string]any{"data": list})
}

func (a *API) listMovements(w http.ResponseWriter, r *http.Request) {
	p, ok := pageQuery(w, r)
	if !ok {
		return
	}
	itemID, ok := intQuery(w, r, "item_id")
	if !ok {
		return
	}
	list, total, err := a.svc.Inventory.Movements(r.Context(), itemID, p)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	writeList(w, list, total, p)
}

func (a *API) openingStock(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ItemID   int64  `json:"item_id"`
		WeightMg int64  `json:"weight_mg"`
		Quantity int    `json:"quantity"`
		Note     string `json:"note"`
	}
	if !decode(w, r, &in) {
		return
	}
	m, err := a.svc.Inventory.Opening(r.Context(), in.ItemID, in.WeightMg, in.Quantity, in.Note)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusCreated, m)
}
