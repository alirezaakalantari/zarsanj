package handler

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
)

// decode reads a JSON body (max 1 MiB, unknown fields rejected). On failure it
// writes the error response and returns false.
func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		WriteError(w, http.StatusBadRequest, "invalid_json", "request body is not valid JSON: "+err.Error())
		return false
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		WriteError(w, http.StatusBadRequest, "invalid_json", "request body must contain a single JSON object")
		return false
	}
	return true
}

// fail maps a service error to the standard error response. Unknown errors are
// logged and shown to the client as a plain 500.
func fail(log *slog.Logger, w http.ResponseWriter, r *http.Request, err error) {
	var inv model.InvalidError
	switch {
	case errors.As(err, &inv):
		WriteError(w, http.StatusBadRequest, "invalid_input", inv.Error())
	case errors.Is(err, model.ErrNotFound):
		WriteError(w, http.StatusNotFound, "not_found", "not found")
	case errors.Is(err, model.ErrConflict):
		WriteError(w, http.StatusConflict, "conflict", "conflicts with existing data (duplicate value, or the record is still in use)")
	case errors.Is(err, model.ErrUnauthorized):
		WriteError(w, http.StatusUnauthorized, "unauthorized", "invalid or missing credentials")
	case errors.Is(err, model.ErrForbidden):
		WriteError(w, http.StatusForbidden, "forbidden", "you do not have permission for this action")
	case errors.Is(err, model.ErrMarket):
		log.Warn("market price", "request_id", RequestIDFrom(r.Context()), "err", err)
		WriteError(w, http.StatusBadGateway, "market_unavailable", "market price is unavailable")
	default:
		log.Error("request failed", "request_id", RequestIDFrom(r.Context()), "err", err)
		WriteError(w, http.StatusInternalServerError, "internal_error", "internal server error")
	}
}

func badRequest(w http.ResponseWriter, msg string) {
	WriteError(w, http.StatusBadRequest, "invalid_input", msg)
}

// pathID parses the {id} path value.
func pathID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		badRequest(w, "id must be a positive integer")
		return 0, false
	}
	return id, true
}

// intQuery reads an optional integer query parameter.
func intQuery(w http.ResponseWriter, r *http.Request, name string) (int64, bool) {
	s := r.URL.Query().Get(name)
	if s == "" {
		return 0, true
	}
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil || n < 0 {
		badRequest(w, name+" must be a non-negative integer")
		return 0, false
	}
	return n, true
}

func pageQuery(w http.ResponseWriter, r *http.Request) (model.Page, bool) {
	limit, ok := intQuery(w, r, "limit")
	if !ok {
		return model.Page{}, false
	}
	offset, ok := intQuery(w, r, "offset")
	if !ok {
		return model.Page{}, false
	}
	return model.Page{Limit: int(limit), Offset: int(offset)}, true
}

// writeList writes {"data": [...], "total": n, "limit": l, "offset": o}.
func writeList(w http.ResponseWriter, data any, total int, p model.Page) {
	limit := p.Limit
	if limit <= 0 {
		limit = 20
	}
	if limit > 200 {
		limit = 200
	}
	WriteJSON(w, http.StatusOK, map[string]any{"data": data, "total": total, "limit": limit, "offset": p.Offset})
}

// dateQuery reads an optional YYYY-MM-DD query parameter as midnight Tehran time.
func dateQuery(w http.ResponseWriter, r *http.Request, name string) (*time.Time, bool) {
	s := r.URL.Query().Get(name)
	if s == "" {
		return nil, true
	}
	t, err := time.ParseInLocation("2006-01-02", s, service.Tehran)
	if err != nil {
		badRequest(w, fmt.Sprintf("%s must be a date like 2026-12-31", name))
		return nil, false
	}
	return &t, true
}

// dateRange reads inclusive from/to dates and returns the half-open range [from, to+1 day).
// Either side may be omitted (nil).
func dateRange(w http.ResponseWriter, r *http.Request) (from, to *time.Time, ok bool) {
	if from, ok = dateQuery(w, r, "from"); !ok {
		return
	}
	if to, ok = dateQuery(w, r, "to"); !ok {
		return
	}
	if to != nil {
		next := to.AddDate(0, 0, 1)
		to = &next
	}
	return from, to, true
}
