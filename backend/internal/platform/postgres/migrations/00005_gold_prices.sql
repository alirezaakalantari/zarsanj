-- +goose Up
-- price18_per_gram is rials per gram of 18-karat gold.
CREATE TABLE gold_prices (
    id               BIGSERIAL PRIMARY KEY,
    price18_per_gram BIGINT NOT NULL CHECK (price18_per_gram > 0),
    source           TEXT NOT NULL DEFAULT 'manual',
    created_by       BIGINT REFERENCES users (id),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX gold_prices_created_at_idx ON gold_prices (created_at DESC);

-- +goose Down
DROP TABLE gold_prices;
