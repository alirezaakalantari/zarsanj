import { useState } from 'react';
import { PackagePlus } from 'lucide-react';
import { Alert } from '../components/Alert';
import { CategoryBadge, MovementDirBadge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { Field } from '../components/Field';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { useAuth } from '../hooks/useAuth';
import { useMovementsList, useRecordOpeningStock, useStockList } from '../hooks/useInventory';
import { useItemLookup } from '../hooks/useLookups';
import { useToast } from '../hooks/useToast';
import { parseGramsToMg, parseIntegerInput } from '../services/calc';
import {
  CATEGORY_OPTIONS,
  formatJalaliDateTime,
  formatWeight,
  localizeErrorMessage,
  REF_TYPE_LABELS,
} from '../services/format';
import { validateOpeningStock } from '../services/validators';

const LIMIT = 20;

export function InventoryPage() {
  const { isOwner } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState('stock');
  const [category, setCategory] = useState('');
  const [karat, setKarat] = useState('');
  const [itemFilter, setItemFilter] = useState('');
  const [offset, setOffset] = useState(0);

  const [openingOpen, setOpeningOpen] = useState(false);
  const [form, setForm] = useState({ item_id: '', weight_grams: '', quantity: '1', note: '' });
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  const stockQuery = useStockList({ category, karat });
  const movementsQuery = useMovementsList({
    item_id: itemFilter,
    limit: LIMIT,
    offset,
  });
  const { items, getItemName } = useItemLookup(true);
  const openingMutation = useRecordOpeningStock();

  const openModal = () => {
    setForm({ item_id: '', weight_grams: '', quantity: '1', note: '' });
    setFormErrors({});
    setSubmitError('');
    setOpeningOpen(true);
  };

  const handleSaveOpening = async (e) => {
    e.preventDefault();
    const errs = validateOpeningStock(form);
    setFormErrors(errs);
    setSubmitError('');
    if (Object.keys(errs).length > 0) return;

    try {
      await openingMutation.mutateAsync({
        item_id: Number(form.item_id),
        weight_mg: parseGramsToMg(form.weight_grams),
        quantity: parseIntegerInput(form.quantity),
        note: form.note.trim(),
      });
      toast.success('موجودی اول دوره با موفقیت ثبت شد.');
      setOpeningOpen(false);
    } catch (err) {
      setSubmitError(localizeErrorMessage(err));
    }
  };

  const stockColumns = [
    {
      key: 'name',
      label: 'نام کالا',
      render: (row) => <span className="fw-600">{row.name}</span>,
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
      key: 'quantity',
      label: 'تعداد موجود',
      render: (row) => (
        <span className={`num fw-600 ${row.quantity <= 0 ? 'text-danger' : ''}`}>
          {row.quantity}
        </span>
      ),
    },
    {
      key: 'weight_mg',
      label: 'وزن موجود',
      align: 'end',
      render: (row) => (
        <span className={`num fw-700 ${row.weight_mg <= 0 ? 'text-danger' : ''}`}>
          {formatWeight(row.weight_mg)}
        </span>
      ),
    },
  ];

  const movementColumns = [
    {
      key: 'created_at',
      label: 'تاریخ و ساعت',
      render: (row) => <span className="num text-xs text-secondary">{formatJalaliDateTime(row.created_at)}</span>,
    },
    {
      key: 'item_id',
      label: 'کالا',
      render: (row) => <span className="fw-600">{getItemName(row.item_id)}</span>,
    },
    {
      key: 'direction',
      label: 'جهت',
      render: (row) => <MovementDirBadge direction={row.direction} />,
    },
    {
      key: 'ref_type',
      label: 'مرجع',
      render: (row) => (
        <span>
          {REF_TYPE_LABELS[row.ref_type] || row.ref_type}
          {row.ref_id ? <span className="num text-muted"> #{row.ref_id}</span> : null}
        </span>
      ),
    },
    {
      key: 'quantity',
      label: 'تعداد',
      render: (row) => <span className="num">{row.quantity}</span>,
    },
    {
      key: 'weight_mg',
      label: 'وزن',
      align: 'end',
      render: (row) => <span className="num fw-600">{formatWeight(row.weight_mg)}</span>,
    },
    {
      key: 'note',
      label: 'توضیح',
      render: (row) => row.note || '—',
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>موجودی انبار</h1>
          <p className="text-sm text-secondary">
            مشاهده موجودی لحظه‌ای هر کالا و تاریخچه کامل ورود و خروج انبار.
          </p>
        </div>
        {isOwner && (
          <button type="button" className="btn btn-primary" onClick={openModal}>
            <PackagePlus size={17} />
            ثبت موجودی اول دوره
          </button>
        )}
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'stock'}
          className={`tab-btn${tab === 'stock' ? ' active' : ''}`}
          onClick={() => setTab('stock')}
        >
          موجودی فعلی
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'movements'}
          className={`tab-btn${tab === 'movements' ? ' active' : ''}`}
          onClick={() => setTab('movements')}
        >
          گردش انبار
        </button>
      </div>

      {tab === 'stock' ? (
        <div className="card">
          <div className="card-header">
            <div className="toolbar">
              <Field label="دسته‌بندی" htmlFor="inv-category">
                <select
                  id="inv-category"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">همه دسته‌ها</option>
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="عیار" htmlFor="inv-karat">
                <select
                  id="inv-karat"
                  className="select"
                  value={karat}
                  onChange={(e) => setKarat(e.target.value)}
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

          {stockQuery.isError && (
            <div className="card-body">
              <Alert variant="danger">{localizeErrorMessage(stockQuery.error)}</Alert>
            </div>
          )}

          <DataTable
            columns={stockColumns}
            rows={stockQuery.data?.data || []}
            rowKey={(row) => row.item_id}
            isLoading={stockQuery.isLoading}
            emptyTitle="موجودی‌ای ثبت نشده است"
            emptyDescription="ابتدا کالا تعریف کنید و موجودی اول دوره یا فاکتور خرید ثبت نمایید."
          />
        </div>
      ) : (
        <div className="card">
          <div className="card-header">
            <div className="toolbar">
              <Field label="فیلتر بر اساس کالا" htmlFor="mov-item">
                <select
                  id="mov-item"
                  className="select"
                  value={itemFilter}
                  onChange={(e) => {
                    setItemFilter(e.target.value);
                    setOffset(0);
                  }}
                >
                  <option value="">همه کالاها</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({it.karat} عیار)
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>

          {movementsQuery.isError && (
            <div className="card-body">
              <Alert variant="danger">{localizeErrorMessage(movementsQuery.error)}</Alert>
            </div>
          )}

          <DataTable
            columns={movementColumns}
            rows={movementsQuery.data?.data || []}
            isLoading={movementsQuery.isLoading}
            emptyTitle="هنوز گردش انباری ثبت نشده است"
          />

          <Pagination
            total={movementsQuery.data?.total || 0}
            limit={LIMIT}
            offset={offset}
            onChange={setOffset}
            disabled={movementsQuery.isFetching}
          />
        </div>
      )}

      <Modal
        open={openingOpen}
        onClose={openingMutation.isPending ? undefined : () => setOpeningOpen(false)}
        title="ثبت موجودی اول دوره"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={openingMutation.isPending}
              onClick={() => setOpeningOpen(false)}
            >
              انصراف
            </button>
            <button
              type="submit"
              form="opening-form"
              className="btn btn-primary"
              disabled={openingMutation.isPending}
            >
              {openingMutation.isPending ? 'در حال ثبت...' : 'ثبت موجودی'}
            </button>
          </>
        }
      >
        <form id="opening-form" className="form-stack" onSubmit={handleSaveOpening} noValidate>
          <Alert variant="info">
            موجودی اول دوره برای هر کالا فقط <strong>یک‌بار</strong> قابل ثبت است.
          </Alert>
          {submitError && <Alert variant="danger">{submitError}</Alert>}
          <Field label="انتخاب کالا" htmlFor="op-item" required error={formErrors.item_id}>
            <select
              id="op-item"
              className={`select${formErrors.item_id ? ' has-error' : ''}`}
              value={form.item_id}
              onChange={(e) => setForm((f) => ({ ...f, item_id: e.target.value }))}
            >
              <option value="">انتخاب کنید...</option>
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} ({it.karat} عیار)
                </option>
              ))}
            </select>
          </Field>
          <div className="form-grid">
            <Field
              label="وزن کل (گرم)"
              htmlFor="op-weight"
              required
              error={formErrors.weight_grams}
              hint="مثال: 25.500"
            >
              <input
                id="op-weight"
                type="text"
                inputMode="decimal"
                className={`input ltr${formErrors.weight_grams ? ' has-error' : ''}`}
                value={form.weight_grams}
                onChange={(e) => setForm((f) => ({ ...f, weight_grams: e.target.value }))}
              />
            </Field>
            <Field label="تعداد" htmlFor="op-qty" required error={formErrors.quantity}>
              <input
                id="op-qty"
                type="text"
                inputMode="numeric"
                className={`input ltr${formErrors.quantity ? ' has-error' : ''}`}
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="یادداشت" htmlFor="op-note">
            <textarea
              id="op-note"
              className="textarea"
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            />
          </Field>
        </form>
      </Modal>
    </>
  );
}
