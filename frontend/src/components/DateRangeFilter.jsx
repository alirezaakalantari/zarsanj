import { Field } from './Field';
import { JalaliDatePicker } from './JalaliDatePicker';

export function DateRangeFilter({ from, to, onFromChange, onToChange, onReset, idPrefix = 'range' }) {
  const hasValue = Boolean(from || to);

  return (
    <div className="date-range-filter">
      <Field label="از تاریخ (شمسی)" htmlFor={`${idPrefix}-from`}>
        <JalaliDatePicker
          id={`${idPrefix}-from`}
          value={from}
          onChange={onFromChange}
          placeholder="شروع بازه"
        />
      </Field>
      <Field label="تا تاریخ (شمسی)" htmlFor={`${idPrefix}-to`}>
        <JalaliDatePicker
          id={`${idPrefix}-to`}
          value={to}
          onChange={onToChange}
          placeholder="پایان بازه"
        />
      </Field>
      {hasValue && onReset && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onReset} style={{ marginBottom: 4 }}>
          پاک کردن بازه
        </button>
      )}
    </div>
  );
}
