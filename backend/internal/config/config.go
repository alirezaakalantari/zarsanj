// Package config loads runtime configuration from environment variables.
package config

import (
	"errors"
	"os"
	"strconv"
)

type Config struct {
	Port      string
	DBURL     string
	JWTSecret string
	// VATBps is the VAT rate in basis points (1000 = 10%), charged on wage and profit.
	VATBps int64
	// CORSOrigin is the browser origin allowed to call the API; "*" means any.
	CORSOrigin string
	// MarketURL answers with the current 18-karat price in the format of tgju.org.
	MarketURL string
	// MarketMinutes is how often every shop gets the market price; 0 turns it off.
	MarketMinutes int64
}

const defaultMarketURL = "https://api.tgju.org/v1/market/indicator/summary-table-data/geram18?lang=fa&order_dir=desc&start=0&length=1"

// Load reads the environment. DB_URL and JWT_SECRET (min 16 chars) are required.
func Load() (Config, error) {
	c := Config{
		Port:          os.Getenv("PORT"),
		DBURL:         os.Getenv("DB_URL"),
		JWTSecret:     os.Getenv("JWT_SECRET"),
		VATBps:        1000,
		MarketMinutes: 10,
	}
	if c.CORSOrigin = os.Getenv("CORS_ORIGIN"); c.CORSOrigin == "" {
		c.CORSOrigin = "*"
	}
	if c.MarketURL = os.Getenv("MARKET_PRICE_URL"); c.MarketURL == "" {
		c.MarketURL = defaultMarketURL
	}
	if c.Port == "" {
		c.Port = "8080"
	}
	if c.DBURL == "" {
		return Config{}, errors.New("DB_URL is required")
	}
	if len(c.JWTSecret) < 16 {
		return Config{}, errors.New("JWT_SECRET is required (at least 16 characters)")
	}
	if v := os.Getenv("VAT_BPS"); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil || n < 0 || n > 10000 {
			return Config{}, errors.New("VAT_BPS must be an integer between 0 and 10000")
		}
		c.VATBps = n
	}
	if v := os.Getenv("MARKET_PRICE_MINUTES"); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil || n < 0 || n > 1440 {
			return Config{}, errors.New("MARKET_PRICE_MINUTES must be an integer between 0 and 1440")
		}
		c.MarketMinutes = n
	}
	return c, nil
}
