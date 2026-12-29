package service

import (
	"context"
	"time"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
)

type ExpenseService struct {
	repo *repository.ExpenseRepository
}

func NewExpenseService(db DB) *ExpenseService {
	return &ExpenseService{repo: repository.NewExpenseRepository(db)}
}

func (s *ExpenseService) Create(ctx context.Context, e model.Expense, userID int64) (model.Expense, error) {
	e.Notes = trim(e.Notes)
	switch {
	case !oneOf(e.Category, model.ExpenseCategories...):
		return model.Expense{}, model.Invalid("category must be rent, salary, utilities, supplies, tax or other")
	case e.Amount <= 0 || e.Amount > maxPayment:
		return model.Expense{}, model.Invalid("amount must be a positive number of rials")
	}
	if _, err := time.Parse(time.DateOnly, e.SpentOn); err != nil {
		return model.Expense{}, model.Invalid("spent_on must be a date like 2026-12-31")
	}
	return s.repo.Create(ctx, e, userID)
}

func (s *ExpenseService) Delete(ctx context.Context, id int64) error { return s.repo.Delete(ctx, id) }

// List covers [from, to); nil leaves that side open.
func (s *ExpenseService) List(ctx context.Context, from, to *time.Time, p model.Page) ([]model.Expense, int, error) {
	return s.repo.List(ctx, from, to, p)
}
