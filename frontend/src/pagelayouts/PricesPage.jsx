import { useState } from 'react';
import { Coins } from 'lucide-react';
import { Alert } from '../components/Alert';
import { Badge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { Field } from '../components/Field';
import { KaratBreakdown } from '../components/KaratBreakdown';
import { MarketPriceButton } from '../components/MarketPriceButton';
import { Pagination } from '../components/Pagination';
import { useAuth } from '../hooks/useAuth';
import { useAutoPrice, useCreatePrice, useLatestPrice, usePricesHistory, useSetAutoPrice } from '../hooks/usePrices';
import { useToast } from '../hooks/useToast';
import { parseIntegerInput } from '../services/calc';
import { formatJalaliDateTime, formatRial, localizeErrorMessage } from '../services/format';
import { isoToJalaliDisplay } from '../services/jalali';
import { validatePriceForm } from '../services/validators';

const LIMIT = 20;

// The server stores a market price as "tgju.org 2026-12-28": the day the price is from.
function sourceLabel(source) {
  const [site, day] = (source || '').split(' ');
  return day ? `بازار ${isoToJalaliDisplay(day)} (${site})` : 'ثبت دستی';
}

export function PricesPage() {
  const { isOwner } = useAuth();
  const toast = useToast();

  const [offset, setOffset] = useState(0);
  const [priceInput, setPriceInput] = useState('');
  const [inputError, setInputError] = useState('');

  const latestQuery = useLatestPrice(true);
  const historyQuery = usePricesHistory({ limit: LIMIT, offset });
  const createMutation = useCreatePrice();
  const autoQuery = useAutoPrice();
  const autoMutation = useSetAutoPrice();
  const isAuto = autoQuery.data?.enabled;

  const setMode = (enabled) =>
    autoMutation.mutate(enabled, {
      onSuccess: () => toast.success(enabled ? 'قیمت از این پس خودکار به‌روز می‌شود.' : 'قیمت از این پس فقط دستی عوض می‌شود.'),
      onError: (err) => toast.error(localizeErrorMessage(err)),
    });

  const previewPrice = parseIntegerInput(priceInput);
  const hasPreview = previewPrice !== null && previewPrice > 0;
  const noPriceYet = latestQuery.isError && latestQuery.error?.status === 404;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validatePriceForm(priceInput);
    setInputError(err);
    if (err) return;

    try {
      await createMutation.mutateAsync(parseIntegerInput(priceInput));
      setPriceInput('');
      setOffset(0);
      toast.success('قیمت روز طلا با موفقیت ثبت شد.');
    } catch (apiErr) {
      setInputError(localizeErrorMessage(apiErr));
    }
  };

  const columns = [
    {
      key: 'id',
      label: 'شناسه',
      render: (row) => <span className="num text-muted">#{row.id}</span>,
    },
    {
      key: 'price18_per_gram',
      label: 'قیمت هر گرم 18 عیار',
      render: (row) => <span className="num fw-700">{formatRial(row.price18_per_gram)}</span>,
    },
    {
      key: 'source',
      label: 'منبع',
      render: (row) => (
        <Badge variant="neutral">{sourceLabel(row.source)}</Badge>
      ),
    },
    {
      key: 'created_at',
      label: 'تاریخ و ساعت ثبت',
      render: (row) => <span className="num text-secondary">{formatJalaliDateTime(row.created_at)}</span>,
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>قیمت روز طلا</h1>
          <p className="text-sm text-secondary">
            مبنای محاسبه تمام فاکتورها و پرداخت‌های طلایی بر اساس نرخ هر گرم 18 عیار است.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Coins size={18} className="text-gold" />
            <h2>آخرین قیمت ثبت‌شده</h2>
          </div>
          {latestQuery.data && (
            <span className="text-xs text-muted num">
              {formatJalaliDateTime(latestQuery.data.created_at)}
            </span>
          )}
        </div>
        <div className="card-body form-stack">
          {noPriceYet && (
            <Alert variant="warning">
              هنوز هیچ قیمتی ثبت نشده است.
              {isOwner
                ? ' از فرم زیر اولین قیمت 18 عیار را ثبت کنید.'
                : ' لطفاً از مدیر فروشگاه بخواهید قیمت روز را ثبت کند.'}
            </Alert>
          )}
          {latestQuery.isError && !noPriceYet && (
            <Alert variant="danger">{localizeErrorMessage(latestQuery.error)}</Alert>
          )}
          <KaratBreakdown
            price18={latestQuery.data?.price18_per_gram || 0}
            karats={latestQuery.data?.karats}
            isLoading={latestQuery.isLoading}
          />
        </div>
      </div>

      {isOwner && autoQuery.data && (
        <div className="card">
          <div className="card-header">
            <h2>روش تعیین قیمت</h2>
            <div role="group" aria-label="روش تعیین قیمت" style={{ display: 'flex', gap: 8 }}>
              {[
                { enabled: true, label: 'خودکار' },
                { enabled: false, label: 'دستی' },
              ].map(({ enabled, label }) => (
                <button
                  key={label}
                  type="button"
                  className={`btn btn-sm ${isAuto === enabled ? 'btn-primary' : 'btn-secondary'}`}
                  aria-pressed={isAuto === enabled}
                  disabled={autoMutation.isPending}
                  onClick={() => isAuto !== enabled && setMode(enabled)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="card-body text-sm text-secondary">
            {isAuto
              ? 'قیمت بازار چند دقیقه یک‌بار از tgju.org ثبت می‌شود. اگر قیمتی را دستی ثبت کنید، روش به «دستی» تغییر می‌کند.'
              : 'قیمت فقط با ثبت شما عوض می‌شود. برای برگشت به قیمت بازار، «خودکار» را بزنید.'}
          </p>
        </div>
      )}

      {isOwner && (
        <div className="card">
          <div className="card-header">
            <h2>ثبت قیمت جدید (ریال به ازای هر گرم 18 عیار)</h2>
            <MarketPriceButton className="btn btn-secondary btn-sm" />
          </div>
          <div className="card-body form-stack">
            <form onSubmit={handleSubmit} className="toolbar" noValidate>
              <Field
                label="قیمت هر گرم طلای 18 عیار (ریال)"
                htmlFor="price18-input"
                required
                error={inputError}
                hint="مثال: 247000000"
                className="search-field"
              >
                <input
                  id="price18-input"
                  type="text"
                  inputMode="numeric"
                  className={`input ltr${inputError ? ' has-error' : ''}`}
                  placeholder="247000000"
                  value={priceInput}
                  onChange={(e) => {
                    setPriceInput(e.target.value);
                    if (inputError) setInputError('');
                  }}
                />
              </Field>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={createMutation.isPending}
                style={{ marginBottom: inputError ? 24 : 20 }}
              >
                {createMutation.isPending ? 'در حال ثبت...' : 'ثبت قیمت روز'}
              </button>
            </form>

            {hasPreview && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="text-xs text-secondary fw-600">
                  پیش‌نمایش نرخ عیارهای دیگر بر اساس {formatRial(previewPrice)}:
                </span>
                <KaratBreakdown price18={previewPrice} />
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2>تاریخچه قیمت‌ها</h2>
        </div>
        {historyQuery.isError && (
          <div className="card-body">
            <Alert variant="danger">{localizeErrorMessage(historyQuery.error)}</Alert>
          </div>
        )}
        <DataTable
          columns={columns}
          rows={historyQuery.data?.data || []}
          isLoading={historyQuery.isLoading}
          emptyTitle="تاریخچه‌ای وجود ندارد"
        />
        <Pagination
          total={historyQuery.data?.total || 0}
          limit={LIMIT}
          offset={offset}
          onChange={setOffset}
          disabled={historyQuery.isFetching}
        />
      </div>
    </>
  );
}
