// Command seed-admin creates a shop and its owner account from ADMIN_USERNAME and
// ADMIN_PASSWORD (and optional ADMIN_NAME, SHOP_NAME). It does nothing if the user already exists.
package main

import (
	"context"
	"errors"
	"fmt"
	"os"

	"github.com/alirezaakalantari/zarsanj/backend/internal/config"
	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/platform/postgres"
	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "seed-admin:", err)
		os.Exit(1)
	}
}

func run() error {
	username, password := os.Getenv("ADMIN_USERNAME"), os.Getenv("ADMIN_PASSWORD")
	if username == "" || password == "" {
		return errors.New("set ADMIN_USERNAME and ADMIN_PASSWORD")
	}
	name := os.Getenv("ADMIN_NAME")
	if name == "" {
		name = "مدیر"
	}
	shop := os.Getenv("SHOP_NAME")
	if shop == "" {
		shop = "طلافروشی زرسنج"
	}
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx := context.Background()
	pool, err := postgres.Connect(ctx, cfg.DBURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	svc := service.NewAuthService(pool, cfg.JWTSecret)
	_, _, err = svc.Signup(ctx, shop, name, username, password)
	var inv model.InvalidError
	if errors.As(err, &inv) && inv.Error() == "username already exists" {
		fmt.Println("owner already exists, nothing to do")
		return nil
	}
	if err != nil {
		return err
	}
	fmt.Println("owner created:", username)
	return nil
}
