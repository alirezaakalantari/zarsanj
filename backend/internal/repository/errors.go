package repository

import (
	"errors"
	"strings"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// mapErr turns driver errors into model sentinel errors.
func mapErr(err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return model.ErrNotFound
	}
	var pg *pgconn.PgError
	if errors.As(err, &pg) {
		switch pg.Code {
		case "23505": // unique_violation
			return model.ErrConflict
		case "23503": // foreign_key_violation (referenced row exists, or target is missing)
			return model.ErrConflict
		}
	}
	return err
}

var likeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

// likePattern builds a case-insensitive "contains" pattern for ILIKE.
func likePattern(s string) string { return "%" + likeEscaper.Replace(s) + "%" }

// clampPage keeps limit within 1..200 (default 20) and offset >= 0.
func clampPage(p model.Page) (limit, offset int) {
	limit, offset = p.Limit, p.Offset
	if limit <= 0 {
		limit = 20
	}
	if limit > 200 {
		limit = 200
	}
	if offset < 0 {
		offset = 0
	}
	return
}
