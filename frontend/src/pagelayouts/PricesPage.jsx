import { useState } from 'react';
import { Coins } from 'lucide-react';
import { Alert } from '../components/Alert';
import { Badge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { Field } from '../components/Field';
import { KaratBreakdown } from '../components/KaratBreakdown';
import { Pagination } from '../components/Pagination';
import { useAuth } from '../hooks/useAuth';
import { useCreatePrice, useLatestPrice, usePricesHistory } from '../hooks/usePrices';
import { useToast } from '../hooks/useToast';
import { parseIntegerInput } from '../services/calc';
import { formatJalaliDateTime, formatRial, localizeErrorMessage } from '../services/format';
import { validatePriceForm } from '../services/validators';

const LIMIT = 20;

export function PricesPage() {
  const { isOwner } = useAuth();
  const toast = useToast();

  const [offset, setOffset] = useState(0);
  const [priceInput, setPriceInput] = useState('');
  const [inputError, setInputError] = useState('');

  const latestQuery = useLatestPrice(true);
  const historyQuery = usePricesHistory({ limit: LIMIT, offset });
  const createMutation = useCreatePrice();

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
        <Badge variant="neutral">{row.source === 'manual' ? 'ثبت دستی' : row.source || 'دستی'}</Badge>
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

      {isOwner && (
        <div className="card">
          <div className="card-header">
            <h2>ثبت قیمت جدید (ریال به ازای هر گرم 18 عیار)</h2>
          </div>
          <div className="card-body form-stack">
            <form onSubmit={handleSubmit} className="toolbar" noValidate>
              <Field
                label="قیمت هر گرم طلای 18 عیار (ریال)"
                htmlFor="price18-input"
                required
                error={inputError}
                hint="مثال: 98000000"
                className="search-field"
              >
                <input
                  id="price18-input"
                  type="text"
                  inputMode="numeric"
                  className={`input ltr${inputError ? ' has-error' : ''}`}
                  placeholder="98000000"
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
