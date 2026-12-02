-- +goose Up
CREATE SEQUENCE invoice_number_seq;

CREATE TABLE invoices (
    id            BIGSERIAL PRIMARY KEY,
    number        BIGINT NOT NULL UNIQUE DEFAULT nextval('invoice_number_seq'),
    kind          TEXT NOT NULL CHECK (kind IN ('sale', 'purchase', 'sale_return')),
    customer_id   BIGINT NOT NULL REFERENCES customers (id),
    vat_bps       BIGINT NOT NULL,
    gold_amount   BIGINT NOT NULL,
    wage_amount   BIGINT NOT NULL,
    profit_amount BIGINT NOT NULL,
    vat_amount    BIGINT NOT NULL,
    total         BIGINT NOT NULL,
    notes         TEXT NOT NULL DEFAULT '',
    created_by    BIGINT REFERENCES users (id),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX invoices_customer_idx ON invoices (customer_id);
CREATE INDEX invoices_created_at_idx ON invoices (created_at);

CREATE TABLE invoice_lines (
    id            BIGSERIAL PRIMARY KEY,
    invoice_id    BIGINT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
    item_id       BIGINT NOT NULL REFERENCES items (id),
    quantity      INT NOT NULL CHECK (quantity > 0),
    weight_mg     BIGINT NOT NULL CHECK (weight_mg > 0),
    karat         INT NOT NULL,
    unit_price    BIGINT NOT NULL,
    gold_amount   BIGINT NOT NULL,
    wage_amount   BIGINT NOT NULL,
    profit_amount BIGINT NOT NULL,
    vat_amount    BIGINT NOT NULL,
    total         BIGINT NOT NULL
);
CREATE INDEX invoice_lines_invoice_idx ON invoice_lines (invoice_id);

-- +goose Down
DROP TABLE invoice_lines;
DROP TABLE invoices;
DROP SEQUENCE invoice_number_seq;
