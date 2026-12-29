package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/config"
	"github.com/alirezaakalantari/zarsanj/backend/internal/handler"
	"github.com/alirezaakalantari/zarsanj/backend/internal/platform/postgres"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
	"github.com/alirezaakalantari/zarsanj/backend/internal/service"
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(log); err != nil {
		log.Error("fatal", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := postgres.Connect(ctx, cfg.DBURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	svc := service.New(pool, service.Config{JWTSecret: cfg.JWTSecret, VATBps: cfg.VATBps, MarketURL: cfg.MarketURL})
	if cfg.MarketMinutes > 0 {
		go svc.Prices.KeepUpdated(ctx, log, time.Duration(cfg.MarketMinutes)*time.Minute)
	}

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           handler.NewRouter(log, repository.NewHealthRepository(pool), svc, cfg.CORSOrigin),
		ReadHeaderTimeout: 5 * time.Second,
	}

	errc := make(chan error, 1)
	go func() {
		log.Info("listening", "addr", srv.Addr)
		errc <- srv.ListenAndServe()
	}()

	select {
	case err := <-errc:
		return err
	case <-ctx.Done():
	}

	log.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
