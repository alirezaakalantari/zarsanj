// Command seed-demo fills an EMPTY database with made-up shop data for a presentation.
// It needs CASHIER_PASSWORD for the demo "cashier" account and refuses a database in use.
package main

import (
	"context"
	"errors"
	"fmt"
	"os"

	"github.com/alirezaakalantari/zarsanj/backend/internal/config"
	"github.com/alirezaakalantari/zarsanj/backend/internal/demo"
	"github.com/alirezaakalantari/zarsanj/backend/internal/platform/postgres"
	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "seed-demo:", err)
		os.Exit(1)
	}
}

func run() error {
	password := os.Getenv("CASHIER_PASSWORD")
	if password == "" {
		return errors.New("set CASHIER_PASSWORD")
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
	if err := demo.Seed(ctx, pool, service.Config{JWTSecret: cfg.JWTSecret, VATBps: cfg.VATBps}, password); err != nil {
		return err
	}
	fmt.Println("demo data created")
	return nil
}
