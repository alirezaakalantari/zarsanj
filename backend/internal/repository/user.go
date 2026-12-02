package repository

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
)

type UserRepository struct{ db DBTX }

func NewUserRepository(db DBTX) *UserRepository { return &UserRepository{db: db} }

const userCols = "id, name, username, password_hash, role, active, created_at"

func (r *UserRepository) Create(ctx context.Context, u model.User) (model.User, error) {
	err := r.db.QueryRow(ctx,
		`INSERT INTO users (name, username, password_hash, role) VALUES ($1, $2, $3, $4)
		 RETURNING `+userCols, u.Name, u.Username, u.PasswordHash, u.Role).
		Scan(&u.ID, &u.Name, &u.Username, &u.PasswordHash, &u.Role, &u.Active, &u.CreatedAt)
	return u, mapErr(err)
}

func (r *UserRepository) ByUsername(ctx context.Context, username string) (model.User, error) {
	var u model.User
	err := r.db.QueryRow(ctx, `SELECT `+userCols+` FROM users WHERE username = $1`, username).
		Scan(&u.ID, &u.Name, &u.Username, &u.PasswordHash, &u.Role, &u.Active, &u.CreatedAt)
	return u, mapErr(err)
}

func (r *UserRepository) ByID(ctx context.Context, id int64) (model.User, error) {
	var u model.User
	err := r.db.QueryRow(ctx, `SELECT `+userCols+` FROM users WHERE id = $1`, id).
		Scan(&u.ID, &u.Name, &u.Username, &u.PasswordHash, &u.Role, &u.Active, &u.CreatedAt)
	return u, mapErr(err)
}
