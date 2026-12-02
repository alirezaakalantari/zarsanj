-- +goose Up
-- weight_mg is milligrams. wage_value: basis points of the gold amount when
-- wage_type = 'percent', rials per gram when wage_type = 'fixed_per_gram'.
CREATE TABLE items (
    id         BIGSERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    category   TEXT NOT NULL CHECK (category IN ('jewelry', 'coin', 'bar', 'melted', 'used')),
    karat      INT NOT NULL CHECK (karat BETWEEN 1 AND 24),
    weight_mg  BIGINT NOT NULL DEFAULT 0 CHECK (weight_mg >= 0),
    wage_type  TEXT NOT NULL DEFAULT 'percent' CHECK (wage_type IN ('percent', 'fixed_per_gram')),
    wage_value BIGINT NOT NULL DEFAULT 0 CHECK (wage_value >= 0),
    code       TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX items_category_karat_idx ON items (category, karat);
CREATE TRIGGER items_updated_at BEFORE UPDATE ON items FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- +goose Down
DROP TABLE items;
