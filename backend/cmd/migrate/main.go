// Command migrate runs database migrations: migrate up|down|status.
// "down" rolls back one migration.
package main

import (
	"context"
	"fmt"
	"os"

	"github.com/alirezaakalantari/zarsanj/backend/internal/config"
	"github.com/alirezaakalantari/zarsanj/backend/internal/platform/postgres"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "migrate:", err)
		os.Exit(1)
	}
}

func run() error {
	if len(os.Args) != 2 || (os.Args[1] != "up" && os.Args[1] != "down" && os.Args[1] != "status") {
		return fmt.Errorf("usage: migrate up|down|status")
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
	return postgres.Migrate(ctx, pool, os.Args[1])
}
