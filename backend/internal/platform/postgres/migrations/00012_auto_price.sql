-- +goose Up
-- true: the server records the market price for this shop. false: only the owner sets it.
ALTER TABLE shops ADD COLUMN auto_price BOOLEAN NOT NULL DEFAULT true;

-- +goose Down
ALTER TABLE shops DROP COLUMN auto_price;
