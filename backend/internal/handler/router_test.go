package handler

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type fakePinger struct{ err error }

func (f fakePinger) Ping(context.Context) error { return f.err }

var discard = slog.New(slog.NewTextHandler(io.Discard, nil))

func do(h http.Handler, path string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

func TestHealth(t *testing.T) {
	rec := do(NewRouter(discard, fakePinger{}, nil, "*"), "/health")
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"database":"ok"`) {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
	if rec.Header().Get("X-Request-ID") == "" {
		t.Fatal("missing X-Request-ID")
	}
}

func TestHealthDatabaseDown(t *testing.T) {
	rec := do(NewRouter(discard, fakePinger{errors.New("boom")}, nil, "*"), "/health")
	if rec.Code != 503 || !strings.Contains(rec.Body.String(), `"database":"down"`) {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
	if strings.Contains(rec.Body.String(), "boom") {
		t.Fatal("error detail leaked to client")
	}
}

func TestRecover(t *testing.T) {
	h := RequestID(Recover(discard)(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { panic("x") })))
	rec := do(h, "/")
	if rec.Code != 500 || !strings.Contains(rec.Body.String(), `"code":"internal_error"`) {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
}

func TestMuxErrorsAreJSON(t *testing.T) {
	h := NewRouter(discard, fakePinger{}, nil, "*")
	rec := do(h, "/nope")
	if rec.Code != 404 || !strings.Contains(rec.Body.String(), `"code":"not_found"`) {
		t.Fatalf("404: got %d %s", rec.Code, rec.Body)
	}
	post := httptest.NewRecorder()
	h.ServeHTTP(post, httptest.NewRequest(http.MethodPost, "/health", nil))
	if post.Code != 405 || !strings.Contains(post.Body.String(), `"code":"method_not_allowed"`) {
		t.Fatalf("405: got %d %s", post.Code, post.Body)
	}
	if post.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("content-type = %q", post.Header().Get("Content-Type"))
	}
}
