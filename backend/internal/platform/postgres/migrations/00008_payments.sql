-- +goose Up
-- direction 'receive' = money or gold received from the customer, 'pay' = paid to them.
-- amount is always the rial value; gold payments also keep weight_mg and karat.
CREATE TABLE payments (
    id          BIGSERIAL PRIMARY KEY,
    customer_id BIGINT NOT NULL REFERENCES customers (id),
    invoice_id  BIGINT REFERENCES invoices (id),
    direction   TEXT NOT NULL CHECK (direction IN ('receive', 'pay')),
    method      TEXT NOT NULL CHECK (method IN ('cash', 'card', 'cheque', 'gold')),
    amount      BIGINT NOT NULL CHECK (amount > 0),
    weight_mg   BIGINT CHECK (weight_mg > 0),
    karat       INT CHECK (karat BETWEEN 1 AND 24),
    paid_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    notes       TEXT NOT NULL DEFAULT '',
    created_by  BIGINT REFERENCES users (id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((method = 'gold') = (weight_mg IS NOT NULL AND karat IS NOT NULL))
);
CREATE INDEX payments_customer_idx ON payments (customer_id);
CREATE INDEX payments_invoice_idx ON payments (invoice_id);

-- +goose Down
DROP TABLE payments;
