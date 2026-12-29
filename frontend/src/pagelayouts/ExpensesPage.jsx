import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Alert } from '../components/Alert';
import { Badge } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { Field } from '../components/Field';
import { JalaliDatePicker } from '../components/JalaliDatePicker';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { SkeletonStatGrid } from '../components/Skeleton';
import { useCreateExpense, useDeleteExpense, useExpensesList } from '../hooks/useExpenses';
import { useProfitLossReport } from '../hooks/useReports';
import { useToast } from '../hooks/useToast';
import { parseIntegerInput } from '../services/calc';
import {
  EXPENSE_CATEGORY_LABELS,
  formatRial,
  isoToJalaliDisplay,
  localizeErrorMessage,
} from '../services/format';
import { currentTehranMonthRange, todayTehranISO } from '../services/jalali';
import { validateExpenseForm } from '../services/validators';

const LIMIT = 20;
const emptyForm = () => ({ category: 'rent', amount: '', spent_on: todayTehranISO(), notes: '' });

export function ExpensesPage() {
  const toast = useToast();
  const [range, setRange] = useState(currentTehranMonthRange);
  const [offset, setOffset] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const query = useExpensesList({ ...range, limit: LIMIT, offset });
  const plQuery = useProfitLossReport(range);
  const createMutation = useCreateExpense();
  const deleteMutation = useDeleteExpense();
  const isSaving = createMutation.isPending;

  const changeRange = (patch) => {
    setRange((r) => ({ ...r, ...patch }));
    setOffset(0);
  };

  const openCreate = () => {
    setForm(emptyForm());
    setErrors({});
    setSubmitError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = validateExpenseForm(form);
    setErrors(errs);
    setSubmitError('');
    if (Object.keys(errs).length > 0) return;
    try {
      await createMutation.mutateAsync({
        category: form.category,
        amount: parseIntegerInput(form.amount),
        spent_on: form.spent_on,
        notes: form.notes.trim(),
      });
      setModalOpen(false);
      toast.success('هزینه با موفقیت ثبت شد.');
    } catch (err) {
      setSubmitError(localizeErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success('هزینه حذف شد.');
    } catch (err) {
      toast.error(localizeErrorMessage(err));
    }
    setDeleteTarget(null);
  };

  const columns = [
    {
      key: 'spent_on',
      label: 'تاریخ',
      render: (row) => <span className="num">{isoToJalaliDisplay(row.spent_on)}</span>,
    },
    {
      key: 'category',
      label: 'دسته',
      render: (row) => <Badge>{EXPENSE_CATEGORY_LABELS[row.category] || row.category}</Badge>,
    },
    { key: 'notes', label: 'توضیحات', render: (row) => row.notes || '—' },
    {
      key: 'amount',
      label: 'مبلغ',
      align: 'end',
      render: (row) => <span className="num fw-600">{formatRial(row.amount)}</span>,
    },
    {
      key: 'actions',
      label: 'عملیات',
      align: 'end',
      render: (row) => (
        <button
          type="button"
          className="btn btn-danger-ghost btn-icon"
          title="حذف"
          aria-label={`حذف هزینه ${EXPENSE_CATEGORY_LABELS[row.category]} ${isoToJalaliDisplay(row.spent_on)}`}
          onClick={() => setDeleteTarget(row)}
        >
          <Trash2 size={16} />
        </button>
      ),
    },
  ];

  const pl = plQuery.data;

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>هزینه‌های مغازه</h1>
          <p className="text-sm text-secondary">
            اجاره، حقوق، قبض‌ها و هزینه‌های دیگر؛ از سود دوره کم می‌شوند.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={17} />
          هزینه جدید
        </button>
      </div>

      <div className="card">
        <div className="card-body compact">
          <DateRangeFilter
            idPrefix="exp"
            from={range.from}
            to={range.to}
            onFromChange={(from) => changeRange({ from })}
            onToChange={(to) => changeRange({ to })}
            onReset={() => changeRange(currentTehranMonthRange())}
          />
        </div>
      </div>

      {(query.isError || plQuery.isError) && (
        <Alert variant="danger">{localizeErrorMessage(query.error || plQuery.error)}</Alert>
      )}

      {plQuery.isLoading ? (
        <SkeletonStatGrid count={3} columnsClass="cols-3" />
      ) : pl ? (
        <div className="kpi-grid cols-3">
          <div className="stat-card">
            <span className="stat-label">سود ناخالص دوره (اجرت + سود)</span>
            <span className="stat-value num">{formatRial(pl.net_margin)}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">جمع هزینه‌های دوره</span>
            <span className="stat-value num text-danger">{formatRial(pl.expenses_total)}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">سود خالص دوره</span>
            <span className={`stat-value num ${pl.net_profit < 0 ? 'text-danger' : 'text-success'}`}>
              {formatRial(pl.net_profit)}
            </span>
          </div>
        </div>
      ) : null}

      <div className="card">
        <DataTable
          columns={columns}
          rows={query.data?.data || []}
          isLoading={query.isLoading}
          emptyTitle="در این بازه هزینه‌ای ثبت نشده است"
        />
        <Pagination
          total={query.data?.total || 0}
          limit={LIMIT}
          offset={offset}
          onChange={setOffset}
          disabled={query.isFetching}
        />
      </div>

      <Modal
        open={modalOpen}
        onClose={isSaving ? undefined : () => setModalOpen(false)}
        title="ثبت هزینه جدید"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={isSaving}
              onClick={() => setModalOpen(false)}
            >
              انصراف
            </button>
            <button type="submit" form="expense-form" className="btn btn-primary" disabled={isSaving}>
              {isSaving ? 'در حال ذخیره...' : 'ثبت هزینه'}
            </button>
          </>
        }
      >
        <form id="expense-form" className="form-stack" onSubmit={handleSave} noValidate>
          {submitError && <Alert variant="danger">{submitError}</Alert>}
          <div className="form-grid">
            <Field label="دسته" htmlFor="exp-category" required>
              <select
                id="exp-category"
                className="select"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="مبلغ (ریال)" htmlFor="exp-amount" required error={errors.amount}>
              <input
                id="exp-amount"
                type="text"
                inputMode="numeric"
                className={`input ltr${errors.amount ? ' has-error' : ''}`}
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </Field>
            <Field label="تاریخ هزینه" htmlFor="exp-date" required error={errors.spent_on} className="col-span-2">
              <JalaliDatePicker
                id="exp-date"
                value={form.spent_on}
                onChange={(v) => setForm((f) => ({ ...f, spent_on: v }))}
              />
            </Field>
            <Field label="توضیحات" htmlFor="exp-notes" className="col-span-2">
              <input
                id="exp-notes"
                type="text"
                className="input"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="حذف هزینه"
        message={
          deleteTarget
            ? `هزینه «${EXPENSE_CATEGORY_LABELS[deleteTarget.category]}» به مبلغ ${formatRial(deleteTarget.amount)} حذف شود؟`
            : ''
        }
        confirmLabel="حذف"
        variant="danger"
        isPending={deleteMutation.isPending}
      />
    </>
  );
}
