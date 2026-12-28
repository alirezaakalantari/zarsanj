import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Alert } from '../components/Alert';
import { ChequeStatusBadge, PaymentDirectionBadge, PaymentMethodBadge } from '../components/Badge';
import { ChequeFields } from '../components/ChequeFields';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { Field } from '../components/Field';
import { JalaliDatePicker } from '../components/JalaliDatePicker';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { useAuth } from '../hooks/useAuth';
import { useCustomerLookup } from '../hooks/useLookups';
import { useCreatePayment, usePaymentsList, useSettleCheque } from '../hooks/usePayments';
import { useLatestPrice } from '../hooks/usePrices';
import { useToast } from '../hooks/useToast';
import {
  goldValue,
  karatPrice,
  normalizeDigits,
  parseGramsToMg,
  parseIntegerInput,
} from '../services/calc';
import {
  CHEQUE_STATUS_LABELS,
  formatJalaliDateTime,
  formatRial,
  formatWeight,
  isoToJalaliDisplay,
  localizeErrorMessage,
  PAYMENT_DIRECTION_LABELS,
  PAYMENT_METHOD_LABELS,
} from '../services/format';
import { isoDateToTehranRFC3339, todayTehranISO } from '../services/jalali';
import { validatePaymentForm } from '../services/validators';

const LIMIT = 20;

export function PaymentsPage() {
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const { isOwner } = useAuth();

  const initialCustomer = searchParams.get('customer_id') || '';
  const [customerFilter, setCustomerFilter] = useState(initialCustomer);
  const [invoiceFilter, setInvoiceFilter] = useState('');
  const [chequeFilter, setChequeFilter] = useState(searchParams.get('cheque_status') || '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState(null);
  const [settling, setSettling] = useState(null); // { row, status }
  const [form, setForm] = useState({
    customer_id: initialCustomer,
    invoice_id: '',
    direction: 'receive',
    method: 'cash',
    amount: '',
    weight_grams: '',
    karat: '18',
    paid_date: '',
    notes: '',
    cheque_number: '',
    cheque_bank: '',
    cheque_due_date: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  const { customers, getCustomerName } = useCustomerLookup(true);
  const priceQuery = useLatestPrice(true);
  const query = usePaymentsList({
    customer_id: customerFilter,
    invoice_id: invoiceFilter,
    cheque_status: chequeFilter,
    from,
    to,
    limit: LIMIT,
    offset,
  });
  const createMutation = useCreatePayment();
  const settleMutation = useSettleCheque();

  const price18 = priceQuery.data?.price18_per_gram || 0;
  const goldPreviewAmount =
    form.method === 'gold' && price18
      ? goldValue(
          parseGramsToMg(form.weight_grams || '0') || 0,
          karatPrice(price18, parseIntegerInput(form.karat) || 0)
        )
      : 0;

  const openModal = () => {
    setForm({
      customer_id: customerFilter || '',
      invoice_id: '',
      direction: 'receive',
      method: 'cash',
      amount: '',
      weight_grams: '',
      karat: '18',
      paid_date: '',
      notes: '',
      cheque_number: '',
      cheque_bank: '',
      cheque_due_date: '',
    });
    setFormErrors({});
    setSubmitError('');
    setModalOpen(true);
  };

  const handleValidate = (e) => {
    e.preventDefault();
    const errs = validatePaymentForm(form);
    if (form.invoice_id.trim()) {
      const invId = parseIntegerInput(form.invoice_id);
      if (!invId || invId <= 0) {
        errs.invoice_id = 'شناسه فاکتور باید عدد صحیح مثبت باشد.';
      }
    }
    setFormErrors(errs);
    setSubmitError('');
    if (Object.keys(errs).length > 0) return;

    const payload = {
      customer_id: Number(form.customer_id),
      invoice_id: form.invoice_id.trim() ? parseIntegerInput(form.invoice_id) : null,
      direction: form.direction,
      method: form.method,
      notes: form.notes.trim(),
    };
    // "Today" is left to the server: a fixed noon would sort before the morning's invoices.
    if (form.paid_date && form.paid_date !== todayTehranISO()) {
      payload.paid_at = isoDateToTehranRFC3339(form.paid_date);
    }
    if (form.method === 'gold') {
      payload.weight_mg = parseGramsToMg(form.weight_grams);
      payload.karat = parseIntegerInput(form.karat);
    } else {
      payload.amount = parseIntegerInput(form.amount);
    }
    if (form.method === 'cheque') {
      payload.cheque_number = normalizeDigits(form.cheque_number).trim();
      payload.cheque_bank = form.cheque_bank.trim();
      payload.cheque_due_date = form.cheque_due_date;
    }

    setPendingPayload(payload);
    setConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    if (!pendingPayload) return;
    try {
      await createMutation.mutateAsync(pendingPayload);
      toast.success('دریافت/پرداخت با موفقیت ثبت شد.');
      setConfirmOpen(false);
      setModalOpen(false);
      setPendingPayload(null);
    } catch (err) {
      setConfirmOpen(false);
      setSubmitError(localizeErrorMessage(err));
    }
  };

  const handleSettle = async () => {
    try {
      await settleMutation.mutateAsync({ id: settling.row.id, status: settling.status });
      toast.success('وضعیت چک ثبت شد.');
    } catch (err) {
      toast.error(localizeErrorMessage(err));
    }
    setSettling(null);
  };

  const columns = [
    {
      key: 'id',
      label: 'شناسه',
      render: (row) => <span className="num text-muted">#{row.id}</span>,
    },
    {
      key: 'customer_id',
      label: 'طرف‌حساب',
      render: (row) => (
        <Link to={`/customers/${row.customer_id}`} className="fw-600">
          {getCustomerName(row.customer_id)}
        </Link>
      ),
    },
    {
      key: 'direction',
      label: 'نوع',
      render: (row) => <PaymentDirectionBadge direction={row.direction} />,
    },
    {
      key: 'method',
      label: 'روش',
      render: (row) => <PaymentMethodBadge method={row.method} />,
    },
    {
      key: 'invoice_id',
      label: 'فاکتور مرتبط',
      render: (row) =>
        row.invoice_id ? (
          <Link to={`/invoices/${row.invoice_id}`} className="num">
            #{row.invoice_id}
          </Link>
        ) : (
          <span className="text-xs text-muted">علی‌الحساب</span>
        ),
    },
    {
      key: 'gold',
      label: 'وزن طلا',
      render: (row) =>
        row.method === 'gold' && row.weight_mg ? (
          <span className="num text-xs">
            {formatWeight(row.weight_mg)} ({row.karat} عیار)
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'cheque',
      label: 'چک',
      render: (row) =>
        row.cheque_status ? (
          <div className="cheque-cell">
            <ChequeStatusBadge status={row.cheque_status} />
            <span className="text-xs">
              {row.cheque_bank} <span className="num">{row.cheque_number}</span>
            </span>
            {row.cheque_due_date && (
              <span
                className={`text-xs ${row.cheque_status === 'pending' && row.cheque_due_date < todayTehranISO() ? 'text-danger' : 'text-secondary'}`}
              >
                سررسید <span className="num">{isoToJalaliDisplay(row.cheque_due_date)}</span>
              </span>
            )}
            {isOwner && row.cheque_status === 'pending' && (
              <span className="cheque-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSettling({ row, status: 'cleared' })}>
                  وصول شد
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSettling({ row, status: 'bounced' })}>
                  برگشت خورد
                </button>
              </span>
            )}
          </div>
        ) : (
          '—'
        ),
    },
    {
      key: 'amount',
      label: 'مبلغ (ریال)',
      align: 'end',
      render: (row) => <span className="num fw-700">{formatRial(row.amount)}</span>,
    },
    {
      key: 'paid_at',
      label: 'تاریخ',
      render: (row) => <span className="num text-xs text-secondary">{formatJalaliDateTime(row.paid_at)}</span>,
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>دریافت و پرداخت</h1>
          <p className="text-sm text-secondary">
            ثبت دریافت‌ها و پرداخت‌های نقدی، کارتی، چک و طلا (متصل به فاکتور یا علی‌الحساب).
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openModal}>
          <Plus size={17} />
          ثبت دریافت / پرداخت
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="toolbar" style={{ width: '100%' }}>
            <Field label="طرف‌حساب" htmlFor="pay-filter-cust">
              <select
                id="pay-filter-cust"
                className="select"
                value={customerFilter}
                onChange={(e) => {
                  setCustomerFilter(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">همه</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="شناسه فاکتور" htmlFor="pay-filter-inv">
              <input
                id="pay-filter-inv"
                type="text"
                inputMode="numeric"
                className="input ltr"
                placeholder="مثال: 12"
                value={invoiceFilter}
                onChange={(e) => {
                  setInvoiceFilter(normalizeDigits(e.target.value).trim());
                  setOffset(0);
                }}
              />
            </Field>
            <Field label="وضعیت چک" htmlFor="pay-filter-cheque">
              <select
                id="pay-filter-cheque"
                className="select"
                value={chequeFilter}
                onChange={(e) => {
                  setChequeFilter(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">همه تراکنش‌ها</option>
                {Object.entries(CHEQUE_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    چک {label}
                  </option>
                ))}
              </select>
            </Field>
            <DateRangeFilter
              idPrefix="pay"
              from={from}
              to={to}
              onFromChange={(v) => {
                setFrom(v);
                setOffset(0);
              }}
              onToChange={(v) => {
                setTo(v);
                setOffset(0);
              }}
              onReset={() => {
                setFrom('');
                setTo('');
                setOffset(0);
              }}
            />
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
          emptyTitle="پرداختی یافت نشد"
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
        onClose={createMutation.isPending ? undefined : () => setModalOpen(false)}
        title="ثبت دریافت / پرداخت"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={createMutation.isPending}
              onClick={() => setModalOpen(false)}
            >
              انصراف
            </button>
            <button type="submit" form="payment-form" className="btn btn-primary">
              بررسی و ثبت
            </button>
          </>
        }
      >
        <form id="payment-form" className="form-stack" onSubmit={handleValidate} noValidate>
          {submitError && <Alert variant="danger">{submitError}</Alert>}
          <div className="form-grid">
            <Field label="طرف‌حساب" htmlFor="pf-cust" required error={formErrors.customer_id}>
              <select
                id="pf-cust"
                className={`select${formErrors.customer_id ? ' has-error' : ''}`}
                value={form.customer_id}
                onChange={(e) => setForm((f) => ({ ...f, customer_id: e.target.value }))}
              >
                <option value="">انتخاب کنید...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="نوع تراکنش" htmlFor="pf-dir" required>
              <select
                id="pf-dir"
                className="select"
                value={form.direction}
                onChange={(e) => setForm((f) => ({ ...f, direction: e.target.value }))}
              >
                <option value="receive">دریافت از طرف‌حساب</option>
                <option value="pay">پرداخت به طرف‌حساب</option>
              </select>
            </Field>
            <Field label="روش" htmlFor="pf-method" required>
              <select
                id="pf-method"
                className="select"
                value={form.method}
                onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
              >
                <option value="cash">نقدی</option>
                <option value="card">کارت‌خوان / انتقال</option>
                <option value="cheque">چک</option>
                <option value="gold">طلا</option>
              </select>
            </Field>
            <Field
              label="شناسه فاکتور (اختیاری)"
              htmlFor="pf-inv"
              error={formErrors.invoice_id}
              hint="برای پرداخت علی‌الحساب خالی بگذارید"
            >
              <input
                id="pf-inv"
                type="text"
                inputMode="numeric"
                className={`input ltr${formErrors.invoice_id ? ' has-error' : ''}`}
                value={form.invoice_id}
                onChange={(e) => setForm((f) => ({ ...f, invoice_id: e.target.value }))}
              />
            </Field>

            {form.method === 'gold' ? (
              <>
                <Field label="وزن طلا (گرم)" htmlFor="pf-weight" required error={formErrors.weight_grams}>
                  <input
                    id="pf-weight"
                    type="text"
                    inputMode="decimal"
                    className={`input ltr${formErrors.weight_grams ? ' has-error' : ''}`}
                    placeholder="5.250"
                    value={form.weight_grams}
                    onChange={(e) => setForm((f) => ({ ...f, weight_grams: e.target.value }))}
                  />
                </Field>
                <Field label="عیار (1 تا 24)" htmlFor="pf-karat" required error={formErrors.karat}>
                  <input
                    id="pf-karat"
                    type="text"
                    inputMode="numeric"
                    className={`input ltr${formErrors.karat ? ' has-error' : ''}`}
                    value={form.karat}
                    onChange={(e) => setForm((f) => ({ ...f, karat: e.target.value }))}
                  />
                </Field>
                <div className="col-span-2">
                  <Alert variant="info">
                    ارزش معادل به نرخ روز:{' '}
                    <strong className="num">
                      {goldPreviewAmount > 0 ? formatRial(goldPreviewAmount) : '—'}
                    </strong>
                    {!price18 && ' (ابتدا قیمت روز طلا را ثبت کنید)'}
                  </Alert>
                </div>
              </>
            ) : (
              <Field
                label="مبلغ (ریال)"
                htmlFor="pf-amount"
                required
                error={formErrors.amount}
                className="col-span-2"
              >
                <input
                  id="pf-amount"
                  type="text"
                  inputMode="numeric"
                  className={`input ltr${formErrors.amount ? ' has-error' : ''}`}
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </Field>
            )}

            {form.method === 'cheque' && (
              <ChequeFields idPrefix="pf" form={form} setForm={setForm} errors={formErrors} />
            )}

            <Field
              label="تاریخ پرداخت (اختیاری)"
              htmlFor="pf-date"
              hint="خالی = زمان فعلی"
              className="col-span-2"
            >
              <JalaliDatePicker
                id="pf-date"
                value={form.paid_date}
                onChange={(v) => setForm((f) => ({ ...f, paid_date: v }))}
                placeholder="پیش‌فرض: امروز"
              />
            </Field>
            <Field label="توضیحات" htmlFor="pf-notes" className="col-span-2">
              <textarea
                id="pf-notes"
                className="textarea"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSubmit}
        title="تأیید نهایی ثبت تراکنش"
        message="رکورد دریافت/پرداخت پس از ثبت قابل ویرایش یا حذف نیست."
        details={
          pendingPayload && (
            <div className="invoice-summary-box" style={{ maxWidth: 'none' }}>
              <div className="summary-row">
                <span>طرف‌حساب</span>
                <strong>{getCustomerName(pendingPayload.customer_id)}</strong>
              </div>
              <div className="summary-row">
                <span>نوع / روش</span>
                <strong>
                  {PAYMENT_DIRECTION_LABELS[pendingPayload.direction]} ({PAYMENT_METHOD_LABELS[pendingPayload.method]})
                </strong>
              </div>
              <div className="summary-row total">
                <span>{pendingPayload.method === 'gold' ? 'مقدار طلا (تخمینی)' : 'مبلغ'}</span>
                <span className="num text-gold">
                  {pendingPayload.method === 'gold'
                    ? `${formatWeight(pendingPayload.weight_mg)} (${pendingPayload.karat} عیار)`
                    : formatRial(pendingPayload.amount)}
                </span>
              </div>
            </div>
          )
        }
        confirmLabel="تأیید و ثبت"
        isPending={createMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(settling)}
        onClose={() => setSettling(null)}
        onConfirm={handleSettle}
        title={settling?.status === 'bounced' ? 'ثبت برگشت چک' : 'ثبت وصول چک'}
        message={
          settling
            ? `چک ${settling.row.cheque_number} به مبلغ ${formatRial(settling.row.amount)}. ${
                settling.status === 'bounced'
                  ? 'مبلغ چک به مانده حساب و فاکتور برمی‌گردد. '
                  : ''
              }این وضعیت پس از ثبت قابل تغییر نیست.`
            : ''
        }
        confirmLabel={settling?.status === 'bounced' ? 'تأیید برگشت' : 'تأیید وصول'}
        variant={settling?.status === 'bounced' ? 'danger' : 'primary'}
        isPending={settleMutation.isPending}
      />
    </>
  );
}
