package handler

import (
	"context"
	"net/http"
	"strings"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
)

type claimsKey struct{}

func claimsFrom(ctx context.Context) service.Claims {
	c, _ := ctx.Value(claimsKey{}).(service.Claims)
	return c
}

// authed requires a valid Bearer token; roles, when given, restricts to those roles.
func (a *API) authed(h http.HandlerFunc, roles ...string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		tok, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || tok == "" {
			fail(a.log, w, r, model.ErrUnauthorized)
			return
		}
		c, err := a.svc.Auth.Parse(tok)
		if err != nil {
			fail(a.log, w, r, err)
			return
		}
		if len(roles) > 0 && !contains(roles, c.Role) {
			fail(a.log, w, r, model.ErrForbidden)
			return
		}
		ctx := repository.WithShop(r.Context(), c.ShopID)
		h(w, r.WithContext(context.WithValue(ctx, claimsKey{}, c)))
	}
}

func (a *API) ownerOnly(h http.HandlerFunc) http.HandlerFunc { return a.authed(h, model.RoleOwner) }

func contains(list []string, s string) bool {
	for _, v := range list {
		if v == s {
			return true
		}
	}
	return false
}

func (a *API) login(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if !decode(w, r, &in) {
		return
	}
	tok, u, err := a.svc.Auth.Login(r.Context(), in.Username, in.Password)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, map[string]any{"token": tok, "token_type": "Bearer", "user": u})
}

func (a *API) signup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ShopName string `json:"shop_name"`
		Name     string `json:"name"`
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if !decode(w, r, &in) {
		return
	}
	tok, u, err := a.svc.Auth.Signup(r.Context(), in.ShopName, in.Name, in.Username, in.Password)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	a.svc.Prices.Wake()
	WriteJSON(w, http.StatusCreated, map[string]any{"token": tok, "token_type": "Bearer", "user": u})
}

func (a *API) me(w http.ResponseWriter, r *http.Request) {
	u, err := a.svc.Auth.Me(r.Context(), claimsFrom(r.Context()).UserID)
	if err != nil {
		fail(a.log, w, r, model.ErrUnauthorized) // token of a deleted user
		return
	}
	WriteJSON(w, http.StatusOK, u)
}

func (a *API) createUser(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name     string `json:"name"`
		Username string `json:"username"`
		Password string `json:"password"`
		Role     string `json:"role"`
	}
	if !decode(w, r, &in) {
		return
	}
	u, err := a.svc.Auth.CreateUser(r.Context(), in.Name, in.Username, in.Password, in.Role)
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusCreated, u)
}

func (a *API) listUsers(w http.ResponseWriter, r *http.Request) {
	list, err := a.svc.Auth.Users(r.Context())
	if err != nil {
		fail(a.log, w, r, err)
		return
	}
	WriteJSON(w, http.StatusOK, map[string]any{"data": list})
}
