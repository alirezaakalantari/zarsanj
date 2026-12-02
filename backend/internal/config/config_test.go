package config

import "testing"

func TestLoad(t *testing.T) {
	t.Setenv("PORT", "")
	t.Setenv("DB_URL", "")
	t.Setenv("JWT_SECRET", "")
	t.Setenv("VAT_BPS", "")
	if _, err := Load(); err == nil {
		t.Fatal("want error when DB_URL is empty")
	}

	t.Setenv("DB_URL", "postgres://x")
	if _, err := Load(); err == nil {
		t.Fatal("want error when JWT_SECRET is missing")
	}

	t.Setenv("JWT_SECRET", "0123456789abcdef")
	c, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if c.Port != "8080" || c.DBURL != "postgres://x" || c.VATBps != 1000 {
		t.Fatalf("unexpected config: %+v", c)
	}

	t.Setenv("PORT", "9000")
	t.Setenv("VAT_BPS", "900")
	c, _ = Load()
	if c.Port != "9000" || c.VATBps != 900 {
		t.Fatalf("unexpected config: %+v", c)
	}

	t.Setenv("VAT_BPS", "abc")
	if _, err := Load(); err == nil {
		t.Fatal("want error for bad VAT_BPS")
	}
}
