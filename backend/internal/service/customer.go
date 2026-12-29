package service

import (
	"context"

	"github.com/alirezaakalantari/zarsanj/backend/internal/model"
	"github.com/alirezaakalantari/zarsanj/backend/internal/repository"
)

type CustomerService struct {
	repo *repository.CustomerRepository
}

func NewCustomerService(db DB) *CustomerService {
	return &CustomerService{repo: repository.NewCustomerRepository(db)}
}

func validateCustomer(c *model.Customer) error {
	c.Name, c.Mobile, c.NationalID = trim(c.Name), trim(c.Mobile), trim(c.NationalID)
	c.Address, c.Notes = trim(c.Address), trim(c.Notes)
	if c.Kind == "" {
		c.Kind = model.KindCustomer
	}
	switch {
	case c.Name == "":
		return model.Invalid("name is required")
	case len(c.Name) > 200:
		return model.Invalid("name is too long")
	case c.Mobile != "" && !mobileRe.MatchString(c.Mobile):
		return model.Invalid("mobile must look like 09123456789")
	case c.NationalID != "" && !nationalIDRe.MatchString(c.NationalID):
		return model.Invalid("national_id must be 10 digits")
	case !oneOf(c.Kind, model.KindCustomer, model.KindSupplier):
		return model.Invalid("kind must be customer or supplier")
	case c.OpeningBalance < -maxPayment || c.OpeningBalance > maxPayment:
		return model.Invalid("opening_balance is out of range")
	case c.CreditLimit < 0 || c.CreditLimit > maxPayment:
		return model.Invalid("credit_limit must be 0 (no limit) or a positive number of rials")
	}
	return nil
}

func (s *CustomerService) Create(ctx context.Context, c model.Customer) (model.Customer, error) {
	if err := validateCustomer(&c); err != nil {
		return model.Customer{}, err
	}
	return s.repo.Create(ctx, c)
}

func (s *CustomerService) Get(ctx context.Context, id int64) (model.Customer, error) {
	return s.repo.Get(ctx, id)
}

// Update keeps the stored opening balance or credit limit when the given one is nil.
func (s *CustomerService) Update(ctx context.Context, c model.Customer, openingBalance, creditLimit *int64) (model.Customer, error) {
	if openingBalance != nil {
		c.OpeningBalance = *openingBalance
	}
	if creditLimit != nil {
		c.CreditLimit = *creditLimit
	}
	if err := validateCustomer(&c); err != nil {
		return model.Customer{}, err
	}
	return s.repo.Update(ctx, c, openingBalance, creditLimit)
}

// Delete refuses a customer with an opening balance: that debt exists nowhere else.
func (s *CustomerService) Delete(ctx context.Context, id int64) error {
	c, err := s.repo.Get(ctx, id)
	if err != nil {
		return err
	}
	if c.OpeningBalance != 0 {
		return model.ErrConflict
	}
	return s.repo.Delete(ctx, id)
}

func (s *CustomerService) List(ctx context.Context, search, kind string, p model.Page) ([]model.Customer, int, error) {
	if kind != "" && !oneOf(kind, model.KindCustomer, model.KindSupplier) {
		return nil, 0, model.Invalid("kind must be customer or supplier")
	}
	return s.repo.List(ctx, trim(search), kind, p)
}
