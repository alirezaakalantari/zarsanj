package repository

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type UserRepository struct{ db DBTX }

func NewUserRepository(db DBTX) *UserRepository { return &UserRepository{db: db} }

const userCols = `id, name, username, password_hash, role, active, created_at, shop_id,
	(SELECT s.name FROM shops s WHERE s.id = users.shop_id)`

func scanUser(row interface{ Scan(...any) error }) (model.User, error) {
	var u model.User
	err := row.Scan(&u.ID, &u.Name, &u.Username, &u.PasswordHash, &u.Role, &u.Active, &u.CreatedAt, &u.ShopID, &u.ShopName)
	return u, mapErr(err)
}

func (r *UserRepository) CreateShop(ctx context.Context, name string) (int64, error) {
	var id int64
	err := r.db.QueryRow(ctx, `INSERT INTO shops (name) VALUES ($1) RETURNING id`, name).Scan(&id)
	return id, err
}

func (r *UserRepository) Create(ctx context.Context, u model.User) (model.User, error) {
	return scanUser(r.db.QueryRow(ctx,
		`INSERT INTO users (name, username, password_hash, role, shop_id) VALUES ($1, $2, $3, $4, $5)
		 RETURNING `+userCols, u.Name, u.Username, u.PasswordHash, u.Role, shopID(ctx)))
}

// ByUsername looks in every shop: usernames are unique across the system, and login
// has no shop yet.
func (r *UserRepository) ByUsername(ctx context.Context, username string) (model.User, error) {
	return scanUser(r.db.QueryRow(ctx, `SELECT `+userCols+` FROM users WHERE username = $1`, username))
}

func (r *UserRepository) ByID(ctx context.Context, id int64) (model.User, error) {
	return scanUser(r.db.QueryRow(ctx, `SELECT `+userCols+` FROM users WHERE id = $1 AND shop_id = $2`, id, shopID(ctx)))
}

func (r *UserRepository) List(ctx context.Context) ([]model.User, error) {
	rows, err := r.db.Query(ctx, `SELECT `+userCols+` FROM users WHERE shop_id = $1 ORDER BY id`, shopID(ctx))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.User{}
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, u)
	}
	return out, rows.Err()
}
