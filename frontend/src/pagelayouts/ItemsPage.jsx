import { useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Alert } from '../components/Alert';
import { CategoryBadge } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { Field } from '../components/Field';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useCreateItem, useDeleteItem, useItemsList, useUpdateItem } from '../hooks/useItems';
import { useToast } from '../hooks/useToast';
import {
  formatBpsToPercent,
  formatMgToGrams,
  parseGramsToMg,
  parseIntegerInput,
  parsePercentToBps,
} from '../services/calc';
import {
  CATEGORY_OPTIONS,
  formatPercent,
  formatRial,
  formatWeight,
  localizeErrorMessage,
} from '../services/format';
import { validateItemForm } from '../services/validators';

const EMPTY_FORM = {
  name: '',
  category: 'jewelry',
  karat: '18',
  weight_grams: '',
  wage_type: 'percent',
  wage_input: '0',
  code: '',
};

const LIMIT = 20;

export function ItemsPage() {
  const { isOwner } = useAuth();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [karatFilter, setKaratFilter] = useState('');
  const [offset, setOffset] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const query = useItemsList({
    q: debouncedSearch,
    category,
    karat: karatFilter,
    limit: LIMIT,
    offset,
  });

  const createMutation = useCreateItem();
  const updateMutation = useUpdateItem();
  const deleteMutation = useDeleteItem();

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setSubmitError('');
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      name: item.name || '',
      category: item.category || 'jewelry',
      karat: String(item.karat || 18),
      weight_grams: item.weight_mg ? formatMgToGrams(item.weight_mg) : '',
      wage_type: item.wage_type || 'percent',
      wage_input:
        item.wage_type === 'fixed_per_gram'
          ? String(item.wage_value || 0)
          : formatBpsToPercent(item.wage_value || 0),
      code: item.code || '',
    });
    setFormErrors({});
    setSubmitError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = validateItemForm(form);
    setFormErrors(errs);
    setSubmitError('');
    if (Object.keys(errs).length > 0) return;

    const payload = {
      name: form.name.trim(),
      category: form.category,
      karat: parseIntegerInput(form.karat),
      weight_mg: form.weight_grams.trim() ? parseGramsToMg(form.weight_grams) : 0,
      wage_type: form.wage_type,
      wage_value:
        form.wage_type === 'fixed_per_gram'
          ? parseIntegerInput(form.wage_input || '0')
          : parsePercentToBps(form.wage_input || '0'),
      code: form.code.trim() || null,
    };

    try {
      if (editing) {
        await updateMutation.mutateAsync({ id: editing.id, payload });
        toast.success('کالا با موفقیت ویرایش شد.');
      } else {
        await createMutation.mutateAsync(payload);
        toast.success('کالای جدید ثبت شد.');
      }
      setModalOpen(false);
    } catch (err) {
      setSubmitError(localizeErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success('کالا حذف شد.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(localizeErrorMessage(err));
      setDeleteTarget(null);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'نام کالا',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="fw-600">{row.name}</span>
          {row.code && <span className="text-xs text-muted num">کد: {row.code}</span>}
        </div>
      ),
    },
    {
      key: 'category',
      label: 'دسته‌بندی',
      render: (row) => <CategoryBadge category={row.category} />,
    },
    {
      key: 'karat',
      label: 'عیار',
      render: (row) => <span className="num fw-600">{row.karat}</span>,
    },
    {
      key: 'weight_mg',
      label: 'وزن پیش‌فرض',
      render: (row) =>
        row.weight_mg > 0 ? <span className="num">{formatWeight(row.weight_mg)}</span> : '—',
    },
    {
      key: 'wage',
      label: 'اجرت',
      render: (row) =>
        row.wage_type === 'fixed_per_gram' ? (
          <span className="num">{formatRial(row.wage_value)} / گرم</span>
        ) : (
          <span className="num">{formatPercent(row.wage_value)}</span>
        ),
    },
    ...(isOwner
      ? [
          {
            key: 'actions',
            label: 'عملیات',
            align: 'end',
            render: (row) => (
              <div className="row-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  title="ویرایش"
                  aria-label={`ویرایش ${row.name}`}
                  onClick={() => openEdit(row)}
                >
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-icon"
                  title="حذف"
                  aria-label={`حذف ${row.name}`}
                  onClick={() => setDeleteTarget(row)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>کالاها</h1>
          <p className="text-sm text-secondary">
            تعریف انواع طلا، عیار، وزن پیش‌فرض، اجرت و بارکد یکتا.
            {!isOwner && ' (فقط خواندنی برای صندوقدار)'}
          </p>
        </div>
        {isOwner && (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={17} />
            کالای جدید
          </button>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div className="toolbar" style={{ width: '100%' }}>
            <Field label="جستجو (نام یا بارکد)" htmlFor="item-search" className="search-field">
              <div className="input-with-icon">
                <Search size={16} aria-hidden="true" />
                <input
                  id="item-search"
                  type="search"
                  className="input"
                  placeholder="نام کالا یا بارکد..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setOffset(0);
                  }}
                />
              </div>
            </Field>
            <Field label="دسته‌بندی" htmlFor="item-category">
              <select
                id="item-category"
                className="select"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">همه دسته‌ها</option>
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="عیار" htmlFor="item-karat">
              <select
                id="item-karat"
                className="select"
                value={karatFilter}
                onChange={(e) => {
                  setKaratFilter(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">همه عیارها</option>
                {[14, 17, 18, 20, 21, 22, 24].map((k) => (
                  <option key={k} value={k}>
                    {k} عیار
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>

        {query.isError && (
          <div className="card-body">
            <Alert variant="danger">{localizeErrorMessage(query.error)}</Alert>
          </div>
        )}

        <DataTable
          columns={columns}
          rows={query.data?.data || []}
          isLoading={query.isLoading}
          emptyTitle="کالایی یافت نشد"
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
        title={editing ? 'ویرایش کالا' : 'ثبت کالای جدید'}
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
            <button type="submit" form="item-form" className="btn btn-primary" disabled={isSaving}>
              {isSaving ? 'در حال ذخیره...' : editing ? 'ذخیره تغییرات' : 'ثبت کالا'}
            </button>
          </>
        }
      >
        <form id="item-form" className="form-stack" onSubmit={handleSave} noValidate>
          {submitError && <Alert variant="danger">{submitError}</Alert>}
          <div className="form-grid">
            <Field label="نام کالا" htmlFor="it-name" required error={formErrors.name}>
              <input
                id="it-name"
                type="text"
                className={`input${formErrors.name ? ' has-error' : ''}`}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </Field>
            <Field label="دسته‌بندی" htmlFor="it-category" required error={formErrors.category}>
              <select
                id="it-category"
                className="select"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="عیار (1 تا 24)" htmlFor="it-karat" required error={formErrors.karat}>
              <input
                id="it-karat"
                type="text"
                inputMode="numeric"
                className={`input ltr${formErrors.karat ? ' has-error' : ''}`}
                value={form.karat}
                onChange={(e) => setForm((f) => ({ ...f, karat: e.target.value }))}
              />
            </Field>
            <Field
              label="وزن پیش‌فرض یک قطعه (گرم)"
              htmlFor="it-weight"
              error={formErrors.weight_grams}
              hint="مثال: 4.250 (اختیاری)"
            >
              <input
                id="it-weight"
                type="text"
                inputMode="decimal"
                className={`input ltr${formErrors.weight_grams ? ' has-error' : ''}`}
                value={form.weight_grams}
                onChange={(e) => setForm((f) => ({ ...f, weight_grams: e.target.value }))}
              />
            </Field>
            <Field label="نوع اجرت" htmlFor="it-wage-type" error={formErrors.wage_type}>
              <select
                id="it-wage-type"
                className="select"
                value={form.wage_type}
                onChange={(e) => setForm((f) => ({ ...f, wage_type: e.target.value, wage_input: '0' }))}
              >
                <option value="percent">درصدی از مبلغ طلا</option>
                <option value="fixed_per_gram">مبلغ ثابت (ریال بر گرم)</option>
              </select>
            </Field>
            <Field
              label={form.wage_type === 'percent' ? 'درصد اجرت (%)' : 'اجرت ثابت (ریال/گرم)'}
              htmlFor="it-wage-val"
              error={formErrors.wage_input}
              hint={form.wage_type === 'percent' ? 'مثال: 7 یا 7.5' : 'مثال: 500000'}
            >
              <input
                id="it-wage-val"
                type="text"
                inputMode="decimal"
                className={`input ltr${formErrors.wage_input ? ' has-error' : ''}`}
                value={form.wage_input}
                onChange={(e) => setForm((f) => ({ ...f, wage_input: e.target.value }))}
              />
            </Field>
            <Field
              label="بارکد / کد یکتا"
              htmlFor="it-code"
              className="col-span-2"
              hint="اختیاری — برای جستجوی سریع هنگام صدور فاکتور"
            >
              <input
                id="it-code"
                type="text"
                className="input ltr"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="حذف کالا"
        message={
          deleteTarget
            ? `آیا از حذف کالای «${deleteTarget.name}» اطمینان دارید؟ کالاهای دارای سابقه انبار قابل حذف نیستند.`
            : ''
        }
        confirmLabel="حذف"
        variant="danger"
        isPending={deleteMutation.isPending}
      />
    </>
  );
}
