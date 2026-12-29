import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Alert } from '../components/Alert';
import { CustomerKindBadge } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { Field } from '../components/Field';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { useAuth } from '../hooks/useAuth';
import {
  useCreateCustomer,
  useCustomersList,
  useDeleteCustomer,
  useUpdateCustomer,
} from '../hooks/useCustomers';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import { normalizeDigits, parseIntegerInput } from '../services/calc';
import { localizeErrorMessage } from '../services/format';
import { validateCustomerForm } from '../services/validators';

const EMPTY_FORM = {
  name: '',
  mobile: '',
  national_id: '',
  address: '',
  notes: '',
  kind: 'customer',
  opening_amount: '',
  opening_side: 'debtor',
  credit_limit: '',
};

const LIMIT = 20;

export function CustomersPage() {
  const { isOwner } = useAuth();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [offset, setOffset] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const query = useCustomersList({
    q: debouncedSearch,
    kind,
    limit: LIMIT,
    offset,
  });

  const createMutation = useCreateCustomer();
  const updateMutation = useUpdateCustomer();
  const deleteMutation = useDeleteCustomer();

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setSubmitError('');
    setModalOpen(true);
  };

  const openEdit = (customer) => {
    setEditing(customer);
    setForm({
      name: customer.name || '',
      mobile: customer.mobile || '',
      national_id: customer.national_id || '',
      address: customer.address || '',
      notes: customer.notes || '',
      kind: customer.kind || 'customer',
      opening_amount: customer.opening_balance ? String(Math.abs(customer.opening_balance)) : '',
      opening_side: customer.opening_balance < 0 ? 'creditor' : 'debtor',
      credit_limit: customer.credit_limit ? String(customer.credit_limit) : '',
    });
    setFormErrors({});
    setSubmitError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = validateCustomerForm(form);
    setFormErrors(errs);
    setSubmitError('');
    if (Object.keys(errs).length > 0) return;

    const payload = {
      name: form.name.trim(),
      mobile: form.mobile.trim(),
      national_id: form.national_id.trim(),
      address: form.address.trim(),
      notes: form.notes.trim(),
      kind: form.kind,
    };
    // Owner only; the API refuses these fields from a cashier.
    if (isOwner) {
      const opening = parseIntegerInput(form.opening_amount);
      payload.opening_balance = form.opening_side === 'creditor' && opening ? -opening : opening;
      payload.credit_limit = parseIntegerInput(form.credit_limit);
    }

    try {
      if (editing) {
        await updateMutation.mutateAsync({ id: editing.id, payload });
        toast.success('اطلاعات طرف‌حساب با موفقیت به‌روزرسانی شد.');
      } else {
        await createMutation.mutateAsync(payload);
        toast.success('طرف‌حساب جدید با موفقیت ثبت شد.');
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
      toast.success('طرف‌حساب حذف شد.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(localizeErrorMessage(err));
      setDeleteTarget(null);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'نام',
      render: (row) => (
        <Link to={`/customers/${row.id}`} className="fw-600">
          {row.name}
        </Link>
      ),
    },
    {
      key: 'kind',
      label: 'نوع',
      render: (row) => <CustomerKindBadge kind={row.kind} />,
    },
    {
      key: 'mobile',
      label: 'موبایل',
      render: (row) => <span className="num text-secondary">{row.mobile || '—'}</span>,
    },
    {
      key: 'national_id',
      label: 'کد ملی',
      render: (row) => <span className="num text-secondary">{row.national_id || '—'}</span>,
    },
    {
      key: 'actions',
      label: 'عملیات',
      align: 'end',
      render: (row) => (
        <div className="row-actions">
          <Link
            to={`/customers/${row.id}`}
            className="btn btn-ghost btn-icon"
            title="مشاهده حساب و گردش"
            aria-label={`مشاهده ${row.name}`}
          >
            <Eye size={16} />
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            title="ویرایش"
            aria-label={`ویرایش ${row.name}`}
            onClick={() => openEdit(row)}
          >
            <Pencil size={16} />
          </button>
          {isOwner && (
            <button
              type="button"
              className="btn btn-danger-ghost btn-icon"
              title="حذف"
              aria-label={`حذف ${row.name}`}
              onClick={() => setDeleteTarget(row)}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      ),
    },
  ];

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>مشتریان و تأمین‌کنندگان</h1>
          <p className="text-sm text-secondary">مدیریت طرف‌حساب‌ها، جستجو و مشاهده مانده حساب هر مشتری.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={17} />
          طرف‌حساب جدید
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="toolbar" style={{ width: '100%' }}>
            <Field label="جستجو (نام یا موبایل)" htmlFor="customer-search" className="search-field">
              <div className="input-with-icon">
                <Search size={16} aria-hidden="true" />
                <input
                  id="customer-search"
                  type="search"
                  className="input"
                  placeholder="نام یا شماره موبایل..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setOffset(0);
                  }}
                />
              </div>
            </Field>
            <Field label="نوع طرف‌حساب" htmlFor="customer-kind">
              <select
                id="customer-kind"
                className="select"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">همه</option>
                <option value="customer">مشتری</option>
                <option value="supplier">تأمین‌کننده</option>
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
          emptyTitle="طرف‌حسابی یافت نشد"
          emptyDescription="می‌توانید یک مشتری یا تأمین‌کننده جدید ثبت کنید."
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
        title={editing ? 'ویرایش طرف‌حساب' : 'ثبت طرف‌حساب جدید'}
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
            <button type="submit" form="customer-form" className="btn btn-primary" disabled={isSaving}>
              {isSaving ? 'در حال ذخیره...' : editing ? 'ذخیره تغییرات' : 'ثبت طرف‌حساب'}
            </button>
          </>
        }
      >
        <form id="customer-form" className="form-stack" onSubmit={handleSave} noValidate>
          {submitError && <Alert variant="danger">{submitError}</Alert>}
          <div className="form-grid">
            <Field label="نام کامل" htmlFor="cust-name" required error={formErrors.name}>
              <input
                id="cust-name"
                type="text"
                className={`input${formErrors.name ? ' has-error' : ''}`}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </Field>
            <Field label="نوع" htmlFor="cust-kind" error={formErrors.kind}>
              <select
                id="cust-kind"
                className="select"
                value={form.kind}
                onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}
              >
                <option value="customer">مشتری</option>
                <option value="supplier">تأمین‌کننده</option>
              </select>
            </Field>
            <Field label="موبایل" htmlFor="cust-mobile" error={formErrors.mobile} hint="مثال: 09123456789">
              <input
                id="cust-mobile"
                type="tel"
                className={`input ltr${formErrors.mobile ? ' has-error' : ''}`}
                value={form.mobile}
                onChange={(e) => setForm((f) => ({ ...f, mobile: normalizeDigits(e.target.value) }))}
              />
            </Field>
            <Field label="کد ملی" htmlFor="cust-nid" error={formErrors.national_id} hint="10 رقم">
              <input
                id="cust-nid"
                type="text"
                inputMode="numeric"
                maxLength={10}
                className={`input ltr${formErrors.national_id ? ' has-error' : ''}`}
                value={form.national_id}
                onChange={(e) => setForm((f) => ({ ...f, national_id: normalizeDigits(e.target.value) }))}
              />
            </Field>
            {isOwner && (
              <>
                <Field
                  label="مانده اول دوره (ریال)"
                  htmlFor="cust-opening"
                  error={formErrors.opening_amount}
                  hint="حساب قبل از شروع کار با زرسنج"
                >
                  <input
                    id="cust-opening"
                    type="text"
                    inputMode="numeric"
                    className={`input ltr${formErrors.opening_amount ? ' has-error' : ''}`}
                    value={form.opening_amount}
                    onChange={(e) => setForm((f) => ({ ...f, opening_amount: e.target.value }))}
                  />
                </Field>
                <Field label="وضعیت مانده" htmlFor="cust-opening-side">
                  <select
                    id="cust-opening-side"
                    className="select"
                    value={form.opening_side}
                    onChange={(e) => setForm((f) => ({ ...f, opening_side: e.target.value }))}
                  >
                    <option value="debtor">بدهکار (به ما بدهی دارد)</option>
                    <option value="creditor">بستانکار (از ما طلب دارد)</option>
                  </select>
                </Field>
                <Field
                  label="سقف اعتبار (ریال)"
                  htmlFor="cust-credit"
                  className="col-span-2"
                  error={formErrors.credit_limit}
                  hint="با رد شدن بدهی از این مبلغ، هنگام فروش هشدار داده می‌شود. خالی = بدون سقف"
                >
                  <input
                    id="cust-credit"
                    type="text"
                    inputMode="numeric"
                    className={`input ltr${formErrors.credit_limit ? ' has-error' : ''}`}
                    value={form.credit_limit}
                    onChange={(e) => setForm((f) => ({ ...f, credit_limit: e.target.value }))}
                  />
                </Field>
              </>
            )}
            <Field label="آدرس" htmlFor="cust-address" className="col-span-2">
              <input
                id="cust-address"
                type="text"
                className="input"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              />
            </Field>
            <Field label="توضیحات" htmlFor="cust-notes" className="col-span-2">
              <textarea
                id="cust-notes"
                className="textarea"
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
        title="حذف طرف‌حساب"
        message={
          deleteTarget
            ? `آیا از حذف «${deleteTarget.name}» اطمینان دارید؟ در صورت وجود فاکتور، پرداخت یا مانده اول دوره، حذف انجام نخواهد شد.`
            : ''
        }
        confirmLabel="حذف"
        variant="danger"
        isPending={deleteMutation.isPending}
      />
    </>
  );
}
