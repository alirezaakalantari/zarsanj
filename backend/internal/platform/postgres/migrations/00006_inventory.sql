-- +goose Up
-- Stock of an item = sum of its movements (in positive, out negative).
CREATE TABLE inventory_movements (
    id         BIGSERIAL PRIMARY KEY,
    item_id    BIGINT NOT NULL REFERENCES items (id),
    direction  TEXT NOT NULL CHECK (direction IN ('in', 'out')),
    weight_mg  BIGINT NOT NULL CHECK (weight_mg >= 0),
    quantity   INT NOT NULL CHECK (quantity >= 0),
    ref_type   TEXT NOT NULL CHECK (ref_type IN ('opening', 'invoice', 'adjustment')),
    ref_id     BIGINT,
    note       TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX inventory_movements_item_idx ON inventory_movements (item_id);

-- +goose Down
DROP TABLE inventory_movements;
