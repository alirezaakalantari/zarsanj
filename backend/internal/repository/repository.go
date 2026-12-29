// Package repository holds data access. Every repository takes a DBTX, so the same
// code runs on the pool or inside a transaction (needed later for invoices).
package repository

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// DBTX is satisfied by *pgxpool.Pool and pgx.Tx.
type DBTX interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type shopKey struct{}

// WithShop puts the shop of the signed-in user in the context. Every query below is
// limited to it; without a shop, reads find nothing and inserts fail.
func WithShop(ctx context.Context, id int64) context.Context {
	return context.WithValue(ctx, shopKey{}, id)
}

func shopID(ctx context.Context) int64 {
	id, _ := ctx.Value(shopKey{}).(int64)
	return id
}

// HealthRepository is the smallest example of the pattern; /health uses it.
type HealthRepository struct{ db DBTX }

func NewHealthRepository(db DBTX) *HealthRepository { return &HealthRepository{db: db} }

func (r *HealthRepository) Ping(ctx context.Context) error {
	var one int
	return r.db.QueryRow(ctx, "SELECT 1").Scan(&one)
}
