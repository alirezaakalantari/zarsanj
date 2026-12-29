package service

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

const tokenTTL = 12 * time.Hour

type AuthService struct {
	db     DB
	users  *repository.UserRepository
	secret []byte
}

func NewAuthService(db DB, secret string) *AuthService {
	return &AuthService{db: db, users: repository.NewUserRepository(db), secret: []byte(secret)}
}

// Claims is what the middleware puts in the request context.
type Claims struct {
	UserID int64
	ShopID int64
	Role   string
}

// dummyHash lets Login spend the same time for unknown users as for wrong passwords.
var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("dummy-password"), bcrypt.DefaultCost)

// Login checks the credentials and returns a signed JWT.
func (s *AuthService) Login(ctx context.Context, username, password string) (string, model.User, error) {
	u, err := s.users.ByUsername(ctx, strings.ToLower(trim(username)))
	if err != nil && !errors.Is(err, model.ErrNotFound) {
		return "", model.User{}, err
	}
	hash := []byte(u.PasswordHash)
	if err != nil {
		hash = dummyHash
	}
	if bcrypt.CompareHashAndPassword(hash, []byte(password)) != nil || u.ID == 0 || !u.Active {
		return "", model.User{}, model.ErrUnauthorized
	}
	tok, err := s.token(u)
	return tok, u, err
}

func (s *AuthService) token(u model.User) (string, error) {
	claims := jwt.RegisteredClaims{
		Subject:   strconv.FormatInt(u.ID, 10),
		IssuedAt:  jwt.NewNumericDate(time.Now()),
		ExpiresAt: jwt.NewNumericDate(time.Now().Add(tokenTTL)),
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, roleClaims{u.Role, u.ShopID, claims}).SignedString(s.secret)
}

type roleClaims struct {
	Role string `json:"role"`
	Shop int64  `json:"shop"`
	jwt.RegisteredClaims
}

// Parse validates a token and returns who it belongs to.
func (s *AuthService) Parse(token string) (Claims, error) {
	var rc roleClaims
	t, err := jwt.ParseWithClaims(token, &rc, func(*jwt.Token) (any, error) { return s.secret, nil },
		jwt.WithValidMethods([]string{"HS256"}), jwt.WithExpirationRequired())
	if err != nil || !t.Valid {
		return Claims{}, model.ErrUnauthorized
	}
	id, err := strconv.ParseInt(rc.Subject, 10, 64)
	if err != nil || rc.Shop <= 0 {
		return Claims{}, model.ErrUnauthorized
	}
	return Claims{UserID: id, ShopID: rc.Shop, Role: rc.Role}, nil
}

func (s *AuthService) Me(ctx context.Context, id int64) (model.User, error) {
	return s.users.ByID(ctx, id)
}

// Users lists the accounts of the shop, oldest first.
func (s *AuthService) Users(ctx context.Context) ([]model.User, error) { return s.users.List(ctx) }

// Signup opens a new, empty shop with its owner account and logs that owner in.
func (s *AuthService) Signup(ctx context.Context, shopName, name, username, password string) (string, model.User, error) {
	shopName = trim(shopName)
	if shopName == "" || len(shopName) > 200 {
		return "", model.User{}, model.Invalid("shop_name is required (max 200 bytes)")
	}
	var u model.User
	err := inTx(ctx, s.db, func(tx pgx.Tx) error {
		users := repository.NewUserRepository(tx)
		id, err := users.CreateShop(ctx, shopName)
		if err != nil {
			return err
		}
		u, err = createUser(repository.WithShop(ctx, id), users, name, username, password, model.RoleOwner)
		return err
	})
	if err != nil {
		return "", model.User{}, err
	}
	tok, err := s.token(u)
	return tok, u, err
}

// CreateUser adds an account to the shop in ctx.
func (s *AuthService) CreateUser(ctx context.Context, name, username, password, role string) (model.User, error) {
	return createUser(ctx, s.users, name, username, password, role)
}

// createUser validates and stores a new user with a bcrypt-hashed password.
func createUser(ctx context.Context, users *repository.UserRepository, name, username, password, role string) (model.User, error) {
	name, username = trim(name), strings.ToLower(trim(username))
	switch {
	case name == "":
		return model.User{}, model.Invalid("name is required")
	case len(username) < 3 || len(username) > 50:
		return model.User{}, model.Invalid("username must be 3-50 characters")
	case len(password) < 8 || len(password) > 72: // bcrypt ignores bytes past 72
		return model.User{}, model.Invalid("password must be 8-72 characters")
	case !oneOf(role, model.RoleOwner, model.RoleCashier):
		return model.User{}, model.Invalid("role must be owner or cashier")
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return model.User{}, err
	}
	u, err := users.Create(ctx, model.User{Name: name, Username: username, PasswordHash: string(hash), Role: role})
	if errors.Is(err, model.ErrConflict) {
		return model.User{}, model.Invalid("username already exists")
	}
	return u, err
}
