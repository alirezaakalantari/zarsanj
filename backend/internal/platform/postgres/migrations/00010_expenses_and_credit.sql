-- +goose Up
CREATE TABLE expenses (
    id         BIGSERIAL PRIMARY KEY,
    category   TEXT NOT NULL CHECK (category IN ('rent', 'salary', 'utilities', 'supplies', 'tax', 'other')),
    amount     BIGINT NOT NULL CHECK (amount > 0),
    spent_on   DATE NOT NULL,
    notes      TEXT NOT NULL DEFAULT '',
    created_by BIGINT REFERENCES users (id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX expenses_spent_on_idx ON expenses (spent_on);

-- opening_balance uses the ledger sign: positive = the customer owed us before using
-- this system. credit_limit 0 means no limit.
ALTER TABLE customers
    ADD COLUMN opening_balance BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN credit_limit    BIGINT NOT NULL DEFAULT 0 CHECK (credit_limit >= 0);

-- +goose Down
ALTER TABLE customers DROP COLUMN opening_balance, DROP COLUMN credit_limit;
DROP TABLE expenses;
