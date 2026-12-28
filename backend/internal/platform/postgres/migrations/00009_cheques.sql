-- +goose Up
-- A pending or cleared cheque counts as paid; a bounced one does not. Cheques recorded
-- before this migration have no number or due date and start as pending.
ALTER TABLE payments
    ADD COLUMN cheque_number     TEXT NOT NULL DEFAULT '',
    ADD COLUMN cheque_bank       TEXT NOT NULL DEFAULT '',
    ADD COLUMN cheque_due_date   DATE,
    ADD COLUMN cheque_status     TEXT CHECK (cheque_status IN ('pending', 'cleared', 'bounced')),
    ADD COLUMN cheque_settled_at TIMESTAMPTZ;
UPDATE payments SET cheque_status = 'pending' WHERE method = 'cheque';
ALTER TABLE payments ADD CONSTRAINT payments_cheque_method_check CHECK ((method = 'cheque') = (cheque_status IS NOT NULL));
CREATE INDEX payments_cheque_due_idx ON payments (cheque_due_date) WHERE cheque_status = 'pending';

-- +goose Down
DROP INDEX payments_cheque_due_idx;
ALTER TABLE payments
    DROP CONSTRAINT payments_cheque_method_check,
    DROP COLUMN cheque_number,
    DROP COLUMN cheque_bank,
    DROP COLUMN cheque_due_date,
    DROP COLUMN cheque_status,
    DROP COLUMN cheque_settled_at;
