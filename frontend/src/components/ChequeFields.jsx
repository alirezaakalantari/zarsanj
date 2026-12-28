import { Field } from './Field';
import { JalaliDatePicker } from './JalaliDatePicker';

/** Number, bank and due date of a cheque, shared by both payment forms. */
export function ChequeFields({ idPrefix, form, setForm, errors }) {
  const text = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  return (
    <>
      <Field label="شماره چک" htmlFor={`${idPrefix}-cheque-number`} required error={errors.cheque_number}>
        <input
          id={`${idPrefix}-cheque-number`}
          type="text"
          inputMode="numeric"
          maxLength={25}
          className={`input ltr${errors.cheque_number ? ' has-error' : ''}`}
          value={form.cheque_number}
          onChange={text('cheque_number')}
        />
      </Field>
      <Field label="بانک" htmlFor={`${idPrefix}-cheque-bank`}>
        <input
          id={`${idPrefix}-cheque-bank`}
          type="text"
          maxLength={50}
          className="input"
          value={form.cheque_bank}
          onChange={text('cheque_bank')}
        />
      </Field>
      <Field
        label="تاریخ سررسید"
        htmlFor={`${idPrefix}-cheque-due`}
        required
        error={errors.cheque_due_date}
        className="col-span-2"
      >
        <JalaliDatePicker
          id={`${idPrefix}-cheque-due`}
          value={form.cheque_due_date}
          onChange={(v) => setForm((f) => ({ ...f, cheque_due_date: v }))}
          placeholder="انتخاب سررسید"
        />
      </Field>
    </>
  );
}
