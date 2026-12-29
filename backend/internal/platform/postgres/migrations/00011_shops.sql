-- +goose Up
-- Every signup gets its own shop. Data from before this migration belongs to shop 1.
CREATE TABLE shops (
    id                  BIGSERIAL PRIMARY KEY,
    name                TEXT NOT NULL,
    last_invoice_number BIGINT NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO shops (name)
SELECT 'فروشگاه من'
WHERE EXISTS (SELECT 1 FROM users) OR EXISTS (SELECT 1 FROM customers) OR EXISTS (SELECT 1 FROM items)
   OR EXISTS (SELECT 1 FROM gold_prices) OR EXISTS (SELECT 1 FROM expenses);

-- The default only fills existing rows; it is dropped so new rows must name their shop.
ALTER TABLE users               ADD COLUMN shop_id BIGINT NOT NULL DEFAULT 1 REFERENCES shops (id);
ALTER TABLE customers           ADD COLUMN shop_id BIGINT NOT NULL DEFAULT 1 REFERENCES shops (id);
ALTER TABLE items               ADD COLUMN shop_id BIGINT NOT NULL DEFAULT 1 REFERENCES shops (id);
ALTER TABLE gold_prices         ADD COLUMN shop_id BIGINT NOT NULL DEFAULT 1 REFERENCES shops (id);
ALTER TABLE inventory_movements ADD COLUMN shop_id BIGINT NOT NULL DEFAULT 1 REFERENCES shops (id);
ALTER TABLE invoices            ADD COLUMN shop_id BIGINT NOT NULL DEFAULT 1 REFERENCES shops (id);
ALTER TABLE payments            ADD COLUMN shop_id BIGINT NOT NULL DEFAULT 1 REFERENCES shops (id);
ALTER TABLE expenses            ADD COLUMN shop_id BIGINT NOT NULL DEFAULT 1 REFERENCES shops (id);
ALTER TABLE users               ALTER COLUMN shop_id DROP DEFAULT;
ALTER TABLE customers           ALTER COLUMN shop_id DROP DEFAULT;
ALTER TABLE items               ALTER COLUMN shop_id DROP DEFAULT;
ALTER TABLE gold_prices         ALTER COLUMN shop_id DROP DEFAULT;
ALTER TABLE inventory_movements ALTER COLUMN shop_id DROP DEFAULT;
ALTER TABLE invoices            ALTER COLUMN shop_id DROP DEFAULT;
ALTER TABLE payments            ALTER COLUMN shop_id DROP DEFAULT;
ALTER TABLE expenses            ALTER COLUMN shop_id DROP DEFAULT;

-- The database itself refuses a row that points at another shop's data.
ALTER TABLE customers ADD CONSTRAINT customers_shop_id_id_key UNIQUE (shop_id, id);
ALTER TABLE items     ADD CONSTRAINT items_shop_id_id_key UNIQUE (shop_id, id);
ALTER TABLE invoices  ADD CONSTRAINT invoices_shop_id_id_key UNIQUE (shop_id, id),
    ADD CONSTRAINT invoices_shop_customer_fkey FOREIGN KEY (shop_id, customer_id) REFERENCES customers (shop_id, id);
ALTER TABLE payments
    ADD CONSTRAINT payments_shop_customer_fkey FOREIGN KEY (shop_id, customer_id) REFERENCES customers (shop_id, id),
    ADD CONSTRAINT payments_shop_invoice_fkey FOREIGN KEY (shop_id, invoice_id) REFERENCES invoices (shop_id, id);
ALTER TABLE inventory_movements
    ADD CONSTRAINT inventory_movements_shop_item_fkey FOREIGN KEY (shop_id, item_id) REFERENCES items (shop_id, id);

-- Item codes and invoice numbers are unique per shop; every shop counts from 1.
ALTER TABLE items DROP CONSTRAINT items_code_key, ADD CONSTRAINT items_shop_code_key UNIQUE (shop_id, code);
UPDATE shops SET last_invoice_number = COALESCE((SELECT max(number) FROM invoices), 0);
ALTER TABLE invoices ALTER COLUMN number DROP DEFAULT, DROP CONSTRAINT invoices_number_key,
    ADD CONSTRAINT invoices_shop_number_key UNIQUE (shop_id, number);
DROP SEQUENCE invoice_number_seq;

CREATE INDEX users_shop_idx ON users (shop_id);
CREATE INDEX payments_shop_idx ON payments (shop_id);
CREATE INDEX inventory_movements_shop_idx ON inventory_movements (shop_id);
CREATE INDEX expenses_shop_idx ON expenses (shop_id, spent_on);
CREATE INDEX gold_prices_shop_idx ON gold_prices (shop_id, created_at DESC);

-- +goose Down
-- +goose StatementBegin
DO $$
BEGIN
    IF (SELECT count(*) FROM shops) > 1 THEN
        RAISE EXCEPTION 'cannot undo: this would mix the data of several shops';
    END IF;
END;
$$;
-- +goose StatementEnd
CREATE SEQUENCE invoice_number_seq;
SELECT setval('invoice_number_seq', COALESCE((SELECT max(number) FROM invoices), 0) + 1, false);
ALTER TABLE payments DROP COLUMN shop_id;
ALTER TABLE inventory_movements DROP COLUMN shop_id;
ALTER TABLE invoices DROP COLUMN shop_id, ADD CONSTRAINT invoices_number_key UNIQUE (number),
    ALTER COLUMN number SET DEFAULT nextval('invoice_number_seq');
ALTER TABLE items DROP COLUMN shop_id, ADD CONSTRAINT items_code_key UNIQUE (code);
ALTER TABLE customers DROP COLUMN shop_id;
ALTER TABLE gold_prices DROP COLUMN shop_id;
ALTER TABLE expenses DROP COLUMN shop_id;
ALTER TABLE users DROP COLUMN shop_id;
DROP TABLE shops;
