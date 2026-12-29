import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, CreditCard, Printer } from 'lucide-react';
import { Alert } from '../components/Alert';
import {
  Badge,
  ChequeStatusBadge,
  InvoiceKindBadge,
  PaymentDirectionBadge,
  PaymentMethodBadge,
} from '../components/Badge';
import { ChequeFields } from '../components/ChequeFields';
import { DataTable } from '../components/DataTable';
import { Field } from '../components/Field';
import { Modal } from '../components/Modal';
import { SkeletonDetailCard } from '../components/Skeleton';
import { useAuth } from '../hooks/useAuth';
import { useInvoice } from '../hooks/useInvoices';
import { useCustomerLookup, useItemLookup } from '../hooks/useLookups';
import { useCreatePayment, usePaymentsList } from '../hooks/usePayments';
import { useLatestPrice } from '../hooks/usePrices';
import { useToast } from '../hooks/useToast';
import { goldValue, karatPrice, normalizeDigits, parseGramsToMg, parseIntegerInput } from '../services/calc';
import {
  formatJalaliDateTime,
  formatPercent,
  formatRial,
  formatWeight,
  INVOICE_KIND_LABELS,
  localizeErrorMessage,
} from '../services/format';
import { validatePaymentForm } from '../services/validators';

export function InvoiceDetailPage() {
  const { user } = useAuth();
  const { id } = useParams();
  const toast = useToast();

  const invoiceQuery = useInvoice(id);
  const paymentsQuery = usePaymentsList({ invoice_id: id, limit: 100, offset: 0 });
  const { getCustomerName } = useCustomerLookup(true);
  const { getItemName } = useItemLookup(true);
  const priceQuery = useLatestPrice(true);
  const createPayment = useCreatePayment();

  const invoice = invoiceQuery.data;
  const remaining = invoice ? Math.max(0, (invoice.total || 0) - (invoice.paid_amount || 0)) : 0;
  const paidPercent =
    invoice && invoice.total > 0
      ? Math.min(100, Math.round(((invoice.paid_amount || 0) / invoice.total) * 100))
      : 0;
  const settleDirection = invoice?.kind === 'sale' ? 'receive' : 'pay';

  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    method: 'cash',
    amount: '',
    weight_grams: '',
    karat: '18',
    notes: '',
    cheque_number: '',
    cheque_bank: '',
    cheque_due_date: '',
  });
  const [payErrors, setPayErrors] = useState({});
  const [paySubmitErr, setPaySubmitErr] = useState('');

  const openPayModal = () => {
    setPayForm({
      method: 'cash',
      amount: String(remaining),
      weight_grams: '',
      karat: '18',
      notes: '',
      cheque_number: '',
      cheque_bank: '',
      cheque_due_date: '',
    });
    setPayErrors({});
    setPaySubmitErr('');
    setPayOpen(true);
  };

  const price18 = priceQuery.data?.price18_per_gram || 0;
  const goldPreviewAmount =
    payForm.method === 'gold' && price18
      ? goldValue(
          parseGramsToMg(payForm.weight_grams || '0') || 0,
          karatPrice(price18, parseIntegerInput(payForm.karat) || 0)
        )
      : 0;

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!invoice) return;
    const errs = validatePaymentForm({
      customer_id: invoice.customer_id,
      ...payForm,
    });
    setPayErrors(errs);
    setPaySubmitErr('');
    if (Object.keys(errs).length > 0) return;

    const payload = {
      customer_id: invoice.customer_id,
      invoice_id: invoice.id,
      direction: settleDirection,
      method: payForm.method,
      notes: payForm.notes.trim(),
    };
    if (payForm.method === 'gold') {
      payload.weight_mg = parseGramsToMg(payForm.weight_grams);
      payload.karat = parseIntegerInput(payForm.karat);
    } else {
      payload.amount = parseIntegerInput(payForm.amount);
    }
    if (payForm.method === 'cheque') {
      payload.cheque_number = normalizeDigits(payForm.cheque_number).trim();
      payload.cheque_bank = payForm.cheque_bank.trim();
      payload.cheque_due_date = payForm.cheque_due_date;
    }

    try {
      await createPayment.mutateAsync(payload);
      toast.success('پرداخت با موفقیت ثبت و به این فاکتور متصل شد.');
      setPayOpen(false);
    } catch (err) {
      setPaySubmitErr(localizeErrorMessage(err));
    }
  };

  const lineColumns = [
    {
      key: 'item_id',
      label: 'کالا',
      render: (row) => <span className="fw-600">{getItemName(row.item_id)}</span>,
    },
    {
      key: 'karat',
      label: 'عیار',
      render: (row) => <span className="num">{row.karat}</span>,
    },
    {
      key: 'quantity',
      label: 'تعداد',
      render: (row) => <span className="num">{row.quantity}</span>,
    },
    {
      key: 'weight_mg',
      label: 'وزن',
      render: (row) => <span className="num">{formatWeight(row.weight_mg)}</span>,
    },
    {
      key: 'unit_price',
      label: 'نرخ گرم',
      render: (row) => <span className="num">{formatRial(row.unit_price, { showUnit: false })}</span>,
    },
    {
      key: 'gold_amount',
      label: 'بهای طلا',
      render: (row) => <span className="num">{formatRial(row.gold_amount, { showUnit: false })}</span>,
    },
    {
      key: 'wage_amount',
      label: 'اجرت',
      render: (row) => <span className="num">{formatRial(row.wage_amount, { showUnit: false })}</span>,
    },
    {
      key: 'profit_amount',
      label: 'سود',
      render: (row) => <span className="num">{formatRial(row.profit_amount, { showUnit: false })}</span>,
    },
    {
      key: 'vat_amount',
      label: 'مالیات',
      render: (row) => <span className="num">{formatRial(row.vat_amount, { showUnit: false })}</span>,
    },
    {
      key: 'total',
      label: 'جمع کل (ریال)',
      align: 'end',
      render: (row) => <span className="num fw-700">{formatRial(row.total, { showUnit: false })}</span>,
    },
  ];

  const paymentColumns = [
    {
      key: 'paid_at',
      label: 'تاریخ',
      render: (row) => <span className="num text-xs text-secondary">{formatJalaliDateTime(row.paid_at)}</span>,
    },
    {
      key: 'direction',
      label: 'جهت',
      render: (row) => <PaymentDirectionBadge direction={row.direction} />,
    },
    {
      key: 'method',
      label: 'روش',
      render: (row) => (
        <>
          <PaymentMethodBadge method={row.method} />{' '}
          {row.cheque_status && <ChequeStatusBadge status={row.cheque_status} />}
        </>
      ),
    },
    {
      key: 'gold',
      label: 'جزئیات طلا',
      render: (row) =>
        row.method === 'gold' && row.weight_mg ? (
          <span className="num text-xs">
            {formatWeight(row.weight_mg)} / {row.karat} عیار
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'amount',
      label: 'مبلغ',
      align: 'end',
      render: (row) => <span className="num fw-600">{formatRial(row.amount)}</span>,
    },
    {
      key: 'notes',
      label: 'یادداشت',
      render: (row) => row.notes || '—',
    },
  ];

  return (
    <>
      <div className="page-header no-print">
        <div className="page-header-text">
          <Link to="/invoices" className="text-xs text-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ArrowRight size={14} />
            بازگشت به لیست فاکتورها
          </Link>
          <h1>{invoice ? `فاکتور شماره #${invoice.number}` : 'جزئیات فاکتور'}</h1>
        </div>
        <div className="page-header-actions">
          {invoice && remaining > 0 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={openPayModal}>
              <CreditCard size={15} />
              ثبت پرداخت
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!invoice}
            onClick={() => window.print()}
          >
            <Printer size={15} />
            چاپ فاکتور
          </button>
        </div>
      </div>

      {invoiceQuery.isError && <Alert variant="danger">{localizeErrorMessage(invoiceQuery.error)}</Alert>}

      {invoiceQuery.isLoading ? (
        <SkeletonDetailCard />
      ) : invoice ? (
        <>
          <div className="print-only" style={{ marginBottom: 16 }}>
            <h1 style={{ fontSize: '1.3rem' }}>{user?.shop_name || 'زرسنج'} — فاکتور {INVOICE_KIND_LABELS[invoice.kind]}</h1>
            <p className="text-sm text-secondary num">شماره #{invoice.number}</p>
          </div>

          <div className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2>مشخصات فاکتور</h2>
                <InvoiceKindBadge kind={invoice.kind} />
              </div>
              <Badge variant={remaining <= 0 ? 'success' : invoice.paid_amount > 0 ? 'warning' : 'danger'}>
                {remaining <= 0 ? 'تسویه شده' : invoice.paid_amount > 0 ? 'پرداخت ناقص' : 'پرداخت نشده'}
              </Badge>
            </div>
            <div className="card-body form-stack">
              <div className="detail-meta-grid">
                <div className="detail-meta-item">
                  <span className="detail-meta-label">شماره فاکتور</span>
                  <span className="detail-meta-value num">#{invoice.number}</span>
                </div>
                <div className="detail-meta-item">
                  <span className="detail-meta-label">طرف‌حساب</span>
                  <span className="detail-meta-value">
                    <Link to={`/customers/${invoice.customer_id}`}>
                      {getCustomerName(invoice.customer_id)}
                    </Link>
                  </span>
                </div>
                <div className="detail-meta-item">
                  <span className="detail-meta-label">تاریخ صدور</span>
                  <span className="detail-meta-value num">{formatJalaliDateTime(invoice.created_at)}</span>
                </div>
                <div className="detail-meta-item">
                  <span className="detail-meta-label">نرخ مالیات (VAT)</span>
                  <span className="detail-meta-value num">{formatPercent(invoice.vat_bps || 0)}</span>
                </div>
              </div>

              <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                  <span>
                    پرداخت‌شده: <strong className="num">{formatRial(invoice.paid_amount || 0)}</strong>
                  </span>
                  <span>
                    مانده: <strong className="num text-danger">{formatRial(remaining)}</strong>
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${paidPercent}%` }} />
                </div>
              </div>

              {invoice.notes && (
                <p className="text-sm text-secondary">
                  <strong>توضیحات:</strong> {invoice.notes}
                </p>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>اقلام فاکتور</h2>
            </div>
            <DataTable columns={lineColumns} rows={invoice.lines || []} isLoading={false} />
            <div className="card-body">
              <div className="invoice-summary-box">
                <div className="summary-row">
                  <span>جمع بهای طلا</span>
                  <span className="num">{formatRial(invoice.gold_amount)}</span>
                </div>
                <div className="summary-row">
                  <span>جمع اجرت</span>
                  <span className="num">{formatRial(invoice.wage_amount)}</span>
                </div>
                <div className="summary-row">
                  <span>جمع سود</span>
                  <span className="num">{formatRial(invoice.profit_amount)}</span>
                </div>
                <div className="summary-row">
                  <span>مالیات بر ارزش افزوده</span>
                  <span className="num">{formatRial(invoice.vat_amount)}</span>
                </div>
                <div className="summary-row total">
                  <span>مبلغ قابل پرداخت / کل فاکتور</span>
                  <span className="num text-gold">{formatRial(invoice.total)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="card no-print">
            <div className="card-header">
              <h2>پرداخت‌های متصل به این فاکتور</h2>
            </div>
            <DataTable
              columns={paymentColumns}
              rows={paymentsQuery.data?.data || []}
              isLoading={paymentsQuery.isLoading}
              skeletonRows={3}
              emptyTitle="هنوز پرداختی به این فاکتور متصل نشده است"
            />
          </div>
        </>
      ) : null}

      <Modal
        open={payOpen}
        onClose={createPayment.isPending ? undefined : () => setPayOpen(false)}
        title={`تسویه فاکتور #${invoice?.number || ''}`}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={createPayment.isPending}
              onClick={() => setPayOpen(false)}
            >
              انصراف
            </button>
            <button
              type="submit"
              form="quick-pay-form"
              className="btn btn-primary"
              disabled={createPayment.isPending}
            >
              {createPayment.isPending ? 'در حال ثبت...' : 'ثبت پرداخت'}
            </button>
          </>
        }
      >
        <form id="quick-pay-form" className="form-stack" onSubmit={handlePaySubmit} noValidate>
          <Alert variant="info">
            نوع تراکنش به‌طور خودکار روی{' '}
            <strong>{settleDirection === 'receive' ? 'دریافت از مشتری' : 'پرداخت به طرف‌حساب'}</strong>{' '}
            تنظیم شده است. مانده قابل تسویه: <strong className="num">{formatRial(remaining)}</strong>
          </Alert>
          {paySubmitErr && <Alert variant="danger">{paySubmitErr}</Alert>}

          <Field label="روش پرداخت" htmlFor="qp-method" required>
            <select
              id="qp-method"
              className="select"
              value={payForm.method}
              onChange={(e) => setPayForm((f) => ({ ...f, method: e.target.value }))}
            >
              <option value="cash">نقدی</option>
              <option value="card">کارت‌خوان / انتقال</option>
              <option value="cheque">چک</option>
              <option value="gold">طلا</option>
            </select>
          </Field>

          {payForm.method === 'gold' ? (
            <div className="form-grid">
              <Field label="وزن طلا (گرم)" htmlFor="qp-weight" required error={payErrors.weight_grams}>
                <input
                  id="qp-weight"
                  type="text"
                  inputMode="decimal"
                  className={`input ltr${payErrors.weight_grams ? ' has-error' : ''}`}
                  value={payForm.weight_grams}
                  onChange={(e) => setPayForm((f) => ({ ...f, weight_grams: e.target.value }))}
                />
              </Field>
              <Field label="عیار (1 تا 24)" htmlFor="qp-karat" required error={payErrors.karat}>
                <input
                  id="qp-karat"
                  type="text"
                  inputMode="numeric"
                  className={`input ltr${payErrors.karat ? ' has-error' : ''}`}
                  value={payForm.karat}
                  onChange={(e) => setPayForm((f) => ({ ...f, karat: e.target.value }))}
                />
              </Field>
              <div className="col-span-2">
                <p className="text-xs text-secondary">
                  ارزش تخمینی به نرخ روز:{' '}
                  <strong className="num text-gold">
                    {goldPreviewAmount > 0 ? formatRial(goldPreviewAmount) : '—'}
                  </strong>
                </p>
              </div>
            </div>
          ) : (
            <Field label="مبلغ (ریال)" htmlFor="qp-amount" required error={payErrors.amount}>
              <input
                id="qp-amount"
                type="text"
                inputMode="numeric"
                className={`input ltr${payErrors.amount ? ' has-error' : ''}`}
                value={payForm.amount}
                onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </Field>
          )}

          {payForm.method === 'cheque' && (
            <div className="form-grid">
              <ChequeFields idPrefix="qp" form={payForm} setForm={setPayForm} errors={payErrors} />
            </div>
          )}

          <Field label="یادداشت" htmlFor="qp-notes">
            <textarea
              id="qp-notes"
              className="textarea"
              value={payForm.notes}
              onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </Field>
        </form>
      </Modal>
    </>
  );
}
