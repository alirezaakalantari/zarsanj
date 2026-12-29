package model

import (
	"errors"
	"time"
)

// Sentinel errors. Handlers map them to HTTP statuses.
var (
	ErrNotFound     = errors.New("not found")
	ErrConflict     = errors.New("conflict")
	ErrUnauthorized = errors.New("unauthorized")
	ErrForbidden    = errors.New("forbidden")
	ErrMarket       = errors.New("market price unavailable")
)

// InvalidError is a bad-input error; its text is safe to show to the client.
type InvalidError string

func (e InvalidError) Error() string { return string(e) }

// Invalid builds an InvalidError.
func Invalid(msg string) error { return InvalidError(msg) }

// Money is in rials and weight in milligrams, both int64. Never use floats for either.

const (
	RoleOwner   = "owner"
	RoleCashier = "cashier"
)

type User struct {
	ID           int64     `json:"id"`
	Name         string    `json:"name"`
	Username     string    `json:"username"`
	PasswordHash string    `json:"-"`
	Role         string    `json:"role"`
	Active       bool      `json:"active"`
	CreatedAt    time.Time `json:"created_at"`
	ShopID       int64     `json:"-"`
	ShopName     string    `json:"shop_name"`
}

const (
	KindCustomer = "customer"
	KindSupplier = "supplier"
)

type Customer struct {
	ID         int64  `json:"id"`
	Name       string `json:"name"`
	Mobile     string `json:"mobile"`
	NationalID string `json:"national_id"`
	Address    string `json:"address"`
	Notes      string `json:"notes"`
	Kind       string `json:"kind"`
	// OpeningBalance is what was owed before using this system, with the ledger sign
	// (positive = they owe us). CreditLimit is the debt to warn at; 0 means no limit.
	OpeningBalance int64     `json:"opening_balance"`
	CreditLimit    int64     `json:"credit_limit"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// Item categories.
var ItemCategories = []string{"jewelry", "coin", "bar", "melted", "used"}

const (
	WagePercent      = "percent"        // WageValue = basis points of the gold amount
	WageFixedPerGram = "fixed_per_gram" // WageValue = rials per gram
)

type Item struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	Category  string `json:"category"`
	Karat     int    `json:"karat"`
	WeightMg  int64  `json:"weight_mg"`
	WageType  string `json:"wage_type"`
	WageValue int64  `json:"wage_value"`
	// Code is the optional unique barcode.
	Code      *string   `json:"code"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type GoldPrice struct {
	ID             int64     `json:"id"`
	Price18PerGram int64     `json:"price18_per_gram"`
	Source         string    `json:"source"`
	CreatedAt      time.Time `json:"created_at"`
}

// PriceView is the latest price plus the derived price of every common karat.
type PriceView struct {
	GoldPrice
	Karats map[int]int64 `json:"karats"`
}

const (
	DirIn  = "in"
	DirOut = "out"
)

type Movement struct {
	ID        int64     `json:"id"`
	ItemID    int64     `json:"item_id"`
	Direction string    `json:"direction"`
	WeightMg  int64     `json:"weight_mg"`
	Quantity  int       `json:"quantity"`
	RefType   string    `json:"ref_type"`
	RefID     *int64    `json:"ref_id"`
	Note      string    `json:"note"`
	CreatedAt time.Time `json:"created_at"`
}

// Stock is the current stock of one item.
type Stock struct {
	ItemID   int64  `json:"item_id"`
	Name     string `json:"name"`
	Category string `json:"category"`
	Karat    int    `json:"karat"`
	WeightMg int64  `json:"weight_mg"`
	Quantity int64  `json:"quantity"`
}

const (
	InvoiceSale       = "sale"
	InvoicePurchase   = "purchase"
	InvoiceSaleReturn = "sale_return"
)

type InvoiceLine struct {
	ID           int64 `json:"id"`
	ItemID       int64 `json:"item_id"`
	Quantity     int   `json:"quantity"`
	WeightMg     int64 `json:"weight_mg"`
	Karat        int   `json:"karat"`
	UnitPrice    int64 `json:"unit_price"` // rials per gram for this karat
	GoldAmount   int64 `json:"gold_amount"`
	WageAmount   int64 `json:"wage_amount"`
	ProfitAmount int64 `json:"profit_amount"`
	VATAmount    int64 `json:"vat_amount"`
	Total        int64 `json:"total"`
}

type Invoice struct {
	ID           int64         `json:"id"`
	Number       int64         `json:"number"`
	Kind         string        `json:"kind"`
	CustomerID   int64         `json:"customer_id"`
	VATBps       int64         `json:"vat_bps"`
	GoldAmount   int64         `json:"gold_amount"`
	WageAmount   int64         `json:"wage_amount"`
	ProfitAmount int64         `json:"profit_amount"`
	VATAmount    int64         `json:"vat_amount"`
	Total        int64         `json:"total"`
	PaidAmount   int64         `json:"paid_amount"`
	Notes        string        `json:"notes"`
	CreatedAt    time.Time     `json:"created_at"`
	Lines        []InvoiceLine `json:"lines,omitempty"`
}

type InvoiceLineInput struct {
	ItemID   int64 `json:"item_id"`
	Quantity int   `json:"quantity"`
	// WeightMg is the total weight of the line; 0 means item weight x quantity.
	WeightMg int64 `json:"weight_mg"`
	// ProfitBps is the seller profit in basis points of the gold amount (sales only).
	ProfitBps int64 `json:"profit_bps"`
	// UnitPrice overrides the price per gram of this karat; 0 means today's price.
	UnitPrice int64 `json:"unit_price"`
}

type InvoiceInput struct {
	Kind       string             `json:"kind"`
	CustomerID int64              `json:"customer_id"`
	Notes      string             `json:"notes"`
	Lines      []InvoiceLineInput `json:"lines"`
}

const (
	PayReceive = "receive"
	PayPay     = "pay"
)

var PayMethods = []string{"cash", "card", "cheque", "gold"}

const (
	ChequePending = "pending"
	ChequeCleared = "cleared"
	ChequeBounced = "bounced"
)

type Payment struct {
	ID         int64     `json:"id"`
	CustomerID int64     `json:"customer_id"`
	InvoiceID  *int64    `json:"invoice_id"`
	Direction  string    `json:"direction"`
	Method     string    `json:"method"`
	Amount     int64     `json:"amount"`
	WeightMg   *int64    `json:"weight_mg"`
	Karat      *int      `json:"karat"`
	PaidAt     time.Time `json:"paid_at"`
	Notes      string    `json:"notes"`
	CreatedAt  time.Time `json:"created_at"`
	// Cheque fields are set only when Method is "cheque". The due date is YYYY-MM-DD.
	ChequeNumber    string     `json:"cheque_number"`
	ChequeBank      string     `json:"cheque_bank"`
	ChequeDueDate   *string    `json:"cheque_due_date"`
	ChequeStatus    *string    `json:"cheque_status"`
	ChequeSettledAt *time.Time `json:"cheque_settled_at"`
}

type PaymentInput struct {
	CustomerID int64      `json:"customer_id"`
	InvoiceID  *int64     `json:"invoice_id"`
	Direction  string     `json:"direction"`
	Method     string     `json:"method"`
	Amount     int64      `json:"amount"` // rials; ignored for gold (computed from weight, karat and today's price)
	WeightMg   int64      `json:"weight_mg"`
	Karat      int        `json:"karat"`
	PaidAt     *time.Time `json:"paid_at"`
	Notes      string     `json:"notes"`

	ChequeNumber  string `json:"cheque_number"`
	ChequeBank    string `json:"cheque_bank"`
	ChequeDueDate string `json:"cheque_due_date"` // YYYY-MM-DD
}

// LedgerEntry is one row of a customer's account history. Amount is signed:
// positive raises what the customer owes us, negative lowers it.
type LedgerEntry struct {
	Date        time.Time `json:"date"`
	Type        string    `json:"type"` // opening, sale, purchase, sale_return, receive, pay, cheque_bounced
	RefID       int64     `json:"ref_id"`
	Description string    `json:"description"`
	Amount      int64     `json:"amount"`
	Balance     int64     `json:"balance"`
}

// Ledger balance > 0 means the customer owes us (debtor); < 0 means we owe them.
type Ledger struct {
	CustomerID    int64         `json:"customer_id"`
	BalanceRial   int64         `json:"balance_rial"`
	BalanceGoldMg *int64        `json:"balance_gold_mg"` // 18-karat equivalent at today's price; null when no price is set
	Entries       []LedgerEntry `json:"entries"`
}

type BalanceTotals struct {
	TotalDebt   int64 `json:"total_debt"`   // sum of what customers owe us
	TotalCredit int64 `json:"total_credit"` // sum of what we owe
}

type CustomerBalance struct {
	CustomerID  int64  `json:"customer_id"`
	Name        string `json:"name"`
	Mobile      string `json:"mobile"`
	BalanceRial int64  `json:"balance_rial"`
}

var ExpenseCategories = []string{"rent", "salary", "utilities", "supplies", "tax", "other"}

// Expense is a running cost of the shop, not tied to a customer or an invoice.
type Expense struct {
	ID        int64     `json:"id"`
	Category  string    `json:"category"`
	Amount    int64     `json:"amount"`
	SpentOn   string    `json:"spent_on"` // YYYY-MM-DD
	Notes     string    `json:"notes"`
	CreatedAt time.Time `json:"created_at"`
}

type Page struct {
	Limit  int
	Offset int
}
