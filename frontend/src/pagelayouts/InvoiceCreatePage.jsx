import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Plus, Search, Trash2 } from 'lucide-react';
import { Alert } from '../components/Alert';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Field } from '../components/Field';
import { useCustomerLedger } from '../hooks/useCustomers';
import { useStockList } from '../hooks/useInventory';
import { useCreateInvoice } from '../hooks/useInvoices';
import { useCustomerLookup, useItemLookup } from '../hooks/useLookups';
import { useLatestPrice } from '../hooks/usePrices';
import { useToast } from '../hooks/useToast';
import {
  calcInvoiceLine,
  DEFAULT_VAT_BPS,
  karatPrice,
  parseGramsToMg,
  parseIntegerInput,
  parsePercentToBps,
} from '../services/calc';
import {
  formatPercent,
  formatRial,
  formatWeight,
  INVOICE_KIND_LABELS,
  localizeErrorMessage,
} from '../services/format';

let lineUid = 1;

function createEmptyLine() {
  return {
    uid: lineUid++,
    item_id: '',
    quantity: '1',
    weight_grams: '',
    profit_percent: '0',
    unit_price: '',
  };
}

export function InvoiceCreatePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [kind, setKind] = useState('sale');
  const [customerId, setCustomerId] = useState(searchParams.get('customer_id') || '');
  const [notes, setNotes] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [lines, setLines] = useState([createEmptyLine()]);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { customers } = useCustomerLookup(true);
  const ledgerQuery = useCustomerLedger(customerId);
  const { items, byId: itemsById } = useItemLookup(true);
  const stockQuery = useStockList({});
  const priceQuery = useLatestPrice(true);
  const createMutation = useCreateInvoice();

  const price18 = priceQuery.data?.price18_per_gram || 0;
  const vatBps = kind === 'purchase' ? 0 : DEFAULT_VAT_BPS;

  const stockByItemId = useMemo(() => {
    const map = new Map();
    for (const s of stockQuery.data?.data || []) {
      map.set(s.item_id, s);
    }
    return map;
  }, [stockQuery.data]);

  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.name.toLowerCase().includes(q) || (it.code && it.code.toLowerCase().includes(q))
    );
  }, [items, itemSearch]);

  const updateLine = (uid, patch) => {
    setLines((prev) => prev.map((l) => (l.uid === uid ? { ...l, ...patch } : l)));
  };

  const removeLine = (uid) => {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.uid !== uid)));
  };

  const addLine = () => {
    setLines((prev) => [...prev, createEmptyLine()]);
  };

  // Compute live BigInt previews and summed stock checks for sale invoices
  const computed = useMemo(() => {
    const previews = [];
    const requestedByItem = new Map();

    let goldTotal = 0;
    let wageTotal = 0;
    let profitTotal = 0;
    let vatTotal = 0;
    let grandTotal = 0;

    for (const line of lines) {
      const item = itemsById.get(Number(line.item_id)) || null;
      const qty = parseIntegerInput(line.quantity) || 0;
      const customWeightMg = line.weight_grams.trim() ? parseGramsToMg(line.weight_grams) : 0;
      const weightMg =
        customWeightMg && customWeightMg > 0
          ? customWeightMg
          : item
            ? (item.weight_mg || 0) * Math.max(qty, 1)
            : 0;
      const customPrice = line.unit_price.trim() ? parseIntegerInput(line.unit_price) : 0;
      const unitPrice =
        customPrice && customPrice > 0
          ? customPrice
          : item
            ? karatPrice(price18, item.karat)
            : 0;
      const profitBps =
        kind === 'purchase' ? 0 : Math.max(0, parsePercentToBps(line.profit_percent || '0') || 0);

      const calc = calcInvoiceLine(kind, item, weightMg, unitPrice, profitBps, vatBps);
      previews.push({ uid: line.uid, item, qty, weightMg, unitPrice, profitBps, calc });

      if (item && qty > 0 && weightMg > 0) {
        const prev = requestedByItem.get(item.id) || { weightMg: 0, qty: 0, item };
        requestedByItem.set(item.id, {
          weightMg: prev.weightMg + weightMg,
          qty: prev.qty + qty,
          item,
        });
      }

      goldTotal += calc.gold_amount;
      wageTotal += calc.wage_amount;
      profitTotal += calc.profit_amount;
      vatTotal += calc.vat_amount;
      grandTotal += calc.total;
    }

    const stockWarnings = [];
    if (kind === 'sale') {
      for (const [id, req] of requestedByItem.entries()) {
        const stock = stockByItemId.get(id);
        const availW = stock?.weight_mg || 0;
        const availQ = stock?.quantity || 0;
        if (req.weightMg > availW || req.qty > availQ) {
          stockWarnings.push(
            `موجودی «${req.item.name}» کافی نیست (درخواستی: ${req.qty} عدد / ${formatWeight(req.weightMg)} — موجودی: ${availQ} عدد / ${formatWeight(availW)}).`
          );
        }
      }
    }

    return { previews, stockWarnings, goldTotal, wageTotal, profitTotal, vatTotal, grandTotal };
  }, [lines, itemsById, price18, kind, vatBps, stockByItemId]);

  const handleValidateAndConfirm = (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!customerId) {
      setErrorMsg('لطفاً طرف‌حساب را انتخاب کنید.');
      return;
    }

    for (let i = 0; i < lines.length; i += 1) {
      const l = lines[i];
      const item = itemsById.get(Number(l.item_id));
      if (!item) {
        setErrorMsg(`ردیف ${i + 1}: لطفاً کالا را انتخاب کنید.`);
        return;
      }
      const qty = parseIntegerInput(l.quantity);
      if (!qty || qty < 1) {
        setErrorMsg(`ردیف ${i + 1}: تعداد باید عدد صحیح مثبت باشد.`);
        return;
      }
      const customMg = l.weight_grams.trim() ? parseGramsToMg(l.weight_grams) : 0;
      if (customMg === null) {
        setErrorMsg(`ردیف ${i + 1}: فرمت وزن معتبر نیست (حداکثر 3 رقم اعشار).`);
        return;
      }
      const finalWeight = customMg > 0 ? customMg : (item.weight_mg || 0) * qty;
      if (finalWeight <= 0) {
        setErrorMsg(`ردیف ${i + 1}: برای این کالا وارد کردن وزن الزامی است.`);
        return;
      }
      if (kind !== 'purchase') {
        const bps = parsePercentToBps(l.profit_percent || '0');
        if (bps === null) {
          setErrorMsg(`ردیف ${i + 1}: درصد سود فروشنده معتبر نیست (0 تا 100).`);
          return;
        }
      }
      const overridePrice = l.unit_price.trim() ? parseIntegerInput(l.unit_price) : 0;
      if (overridePrice === null) {
        setErrorMsg(`ردیف ${i + 1}: نرخ واحد باید عدد صحیح باشد.`);
        return;
      }
      if (overridePrice === 0 && !price18) {
        setErrorMsg(`ردیف ${i + 1}: قیمت روز ثبت نشده است؛ ابتدا قیمت روز را ثبت کنید یا نرخ واحد را دستی وارد نمایید.`);
        return;
      }
    }

    if (computed.stockWarnings.length > 0) {
      setErrorMsg(computed.stockWarnings[0]);
      return;
    }

    setConfirmOpen(true);
  };

  const handleSubmit = async () => {
    const payload = {
      kind,
      customer_id: Number(customerId),
      notes: notes.trim(),
      lines: lines.map((l, i) => {
        const customMg = l.weight_grams.trim() ? parseGramsToMg(l.weight_grams) : 0;
        const profitBps = kind === 'purchase' ? 0 : parsePercentToBps(l.profit_percent || '0') || 0;
        return {
          item_id: Number(l.item_id),
          quantity: parseIntegerInput(l.quantity) || 1,
          weight_mg: customMg || 0,
          profit_bps: profitBps,
          // The rate on the screen, so an automatic price change cannot alter the total.
          unit_price: computed.previews[i].unitPrice,
        };
      }),
    };

    try {
      const created = await createMutation.mutateAsync(payload);
      setConfirmOpen(false);
      toast.success(`فاکتور #${created.number} با موفقیت ثبت شد.`);
      navigate(`/invoices/${created.id}`);
    } catch (err) {
      setConfirmOpen(false);
      setErrorMsg(localizeErrorMessage(err));
    }
  };

  const selectedCustomer = customers.find((c) => String(c.id) === String(customerId));
  // A warning, not a block: the sale may be paid in full right after the invoice.
  const creditLimit = selectedCustomer?.credit_limit || 0;
  const debtAfter = (ledgerQuery.data?.balance_rial || 0) + computed.grandTotal;
  const creditWarning =
    kind === 'sale' && ledgerQuery.data && computed.grandTotal > 0 && creditLimit > 0 && debtAfter > creditLimit
      ? `بدهی «${selectedCustomer.name}» با این فاکتور به ${formatRial(debtAfter)} می‌رسد و از سقف اعتبار او (${formatRial(creditLimit)}) بیشتر می‌شود. پیش از تحویل کالا، پرداخت بگیرید.`
      : '';

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <Link to="/invoices" className="text-xs text-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ArrowRight size={14} />
            بازگشت به لیست فاکتورها
          </Link>
          <h1>صدور فاکتور جدید</h1>
          <p className="text-sm text-secondary">
            محاسبات پیش‌نمایش دقیقاً منطبق با منطق سرور است؛ مبلغ نهایی و مالیات توسط سرور تأیید و ثبت می‌شود.
          </p>
        </div>
      </div>

      <form className="form-stack" onSubmit={handleValidateAndConfirm} noValidate>
        {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}
        {computed.stockWarnings.length > 0 && (
          <Alert variant="warning">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {computed.stockWarnings.map((w, idx) => (
                <span key={idx}>{w}</span>
              ))}
            </div>
          </Alert>
        )}

        {creditWarning && <Alert variant="warning">{creditWarning}</Alert>}

        <div className="card">
          <div className="card-header">
            <h2>مشخصات فاکتور</h2>
          </div>
          <div className="card-body">
            <div className="form-grid cols-3">
              <Field label="نوع فاکتور" htmlFor="new-inv-kind" required>
                <select
                  id="new-inv-kind"
                  className="select"
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                >
                  <option value="sale">فروش</option>
                  <option value="purchase">خرید از مشتری/تأمین‌کننده</option>
                  <option value="sale_return">برگشت از فروش</option>
                </select>
              </Field>

              <Field label="طرف‌حساب" htmlFor="new-inv-customer" required>
                <select
                  id="new-inv-customer"
                  className="select"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  <option value="">انتخاب طرف‌حساب...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.mobile ? `(${c.mobile})` : ''}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="جستجوی سریع کالا / بارکد"
                htmlFor="quick-item-filter"
                hint="لیست کالاهای داخل ردیف‌ها فیلتر می‌شود"
              >
                <div className="input-with-icon">
                  <Search size={15} aria-hidden="true" />
                  <input
                    id="quick-item-filter"
                    type="search"
                    className="input"
                    placeholder="نام یا بارکد..."
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                  />
                </div>
              </Field>

              <Field label="یادداشت فاکتور" htmlFor="new-inv-notes" className="col-span-2">
                <input
                  id="new-inv-notes"
                  type="text"
                  className="input"
                  placeholder="توضیحات اختیاری..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2>ردیف‌های فاکتور</h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={addLine}>
              <Plus size={15} />
              افزودن ردیف
            </button>
          </div>
          <div className="table-scroll">
            <table className="data-table invoice-lines-table">
              <thead>
                <tr>
                  <th style={{ minWidth: 210 }}>کالا</th>
                  <th style={{ width: 90 }}>تعداد</th>
                  <th style={{ width: 120 }}>وزن کل (گرم)</th>
                  {kind !== 'purchase' && <th style={{ width: 105 }}>سود (%)</th>}
                  <th style={{ width: 145 }}>نرخ واحد (اختیاری)</th>
                  <th style={{ minWidth: 150 }} className="align-end">جمع ردیف (تخمینی)</th>
                  <th style={{ width: 44 }}></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line, idx) => {
                  const preview = computed.previews[idx];
                  const selectedItem = preview?.item;
                  const stock = selectedItem ? stockByItemId.get(selectedItem.id) : null;
                  const options =
                    selectedItem && !filteredItems.some((it) => it.id === selectedItem.id)
                      ? [selectedItem, ...filteredItems]
                      : filteredItems;
                  return (
                    <tr key={line.uid}>
                      <td>
                        <select
                          aria-label={`کالای ردیف ${idx + 1}`}
                          className="select"
                          value={line.item_id}
                          onChange={(e) => updateLine(line.uid, { item_id: e.target.value })}
                        >
                          <option value="">انتخاب کالا...</option>
                          {options.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.name} ({it.karat} عیار{it.code ? ` • ${it.code}` : ''})
                            </option>
                          ))}
                        </select>
                        {selectedItem && (
                          <span className="text-xs text-muted" style={{ display: 'block', marginTop: 4 }}>
                            موجودی: <span className="num">{stock?.quantity || 0}</span> عدد /{' '}
                            <span className="num">{formatWeight(stock?.weight_mg || 0)}</span>
                            {selectedItem.wage_type === 'fixed_per_gram'
                              ? ` • اجرت: ${formatRial(selectedItem.wage_value)}/گ`
                              : ` • اجرت: ${formatPercent(selectedItem.wage_value)}`}
                          </span>
                        )}
                      </td>
                      <td>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`تعداد ردیف ${idx + 1}`}
                          className="input ltr"
                          value={line.quantity}
                          onChange={(e) => updateLine(line.uid, { quantity: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`وزن ردیف ${idx + 1}`}
                          className="input ltr"
                          placeholder={
                            selectedItem?.weight_mg
                              ? formatWeight(selectedItem.weight_mg * (parseIntegerInput(line.quantity) || 1), {
                                  showUnit: false,
                                })
                              : '0.000'
                          }
                          value={line.weight_grams}
                          onChange={(e) => updateLine(line.uid, { weight_grams: e.target.value })}
                        />
                      </td>
                      {kind !== 'purchase' && (
                        <td>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`سود ردیف ${idx + 1}`}
                            className="input ltr"
                            placeholder="0"
                            value={line.profit_percent}
                            onChange={(e) => updateLine(line.uid, { profit_percent: e.target.value })}
                          />
                        </td>
                      )}
                      <td>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`نرخ واحد ردیف ${idx + 1}`}
                          className="input ltr"
                          placeholder={
                            selectedItem && price18
                              ? String(karatPrice(price18, selectedItem.karat))
                              : 'نرخ روز'
                          }
                          value={line.unit_price}
                          onChange={(e) => updateLine(line.uid, { unit_price: e.target.value })}
                        />
                      </td>
                      <td className="align-end">
                        <span className="num fw-700">
                          {formatRial(preview?.calc?.total || 0)}
                        </span>
                        {preview?.calc?.gold_amount > 0 && kind !== 'purchase' && (
                          <span className="text-xs text-muted" style={{ display: 'block', marginTop: 4 }}>
                            طلا: <span className="num">{formatRial(preview.calc.gold_amount, { showUnit: false })}</span>
                          </span>
                        )}
                      </td>
                      <td className="align-center">
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-icon"
                          disabled={lines.length <= 1}
                          onClick={() => removeLine(line.uid)}
                          aria-label={`حذف ردیف ${idx + 1}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="card-body">
            <div className="invoice-summary-box">
              <div className="summary-row">
                <span>جمع بهای طلا</span>
                <span className="num fw-600">{formatRial(computed.goldTotal)}</span>
              </div>
              {kind !== 'purchase' && (
                <>
                  <div className="summary-row">
                    <span>جمع اجرت ساخت</span>
                    <span className="num">{formatRial(computed.wageTotal)}</span>
                  </div>
                  <div className="summary-row">
                    <span>جمع سود فروشنده</span>
                    <span className="num">{formatRial(computed.profitTotal)}</span>
                  </div>
                  <div className="summary-row">
                    <span>مالیات بر ارزش افزوده (تخمینی {formatPercent(vatBps)})</span>
                    <span className="num">{formatRial(computed.vatTotal)}</span>
                  </div>
                </>
              )}
              <div className="summary-row total">
                <span>جمع کل فاکتور (پیش‌نمایش)</span>
                <span className="num text-gold">{formatRial(computed.grandTotal)}</span>
              </div>
            </div>

            <div className="form-actions" style={{ marginTop: 18 }}>
              <Link to="/invoices" className="btn btn-secondary">
                انصراف
              </Link>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={createMutation.isPending}
              >
                بررسی و ثبت فاکتور
              </button>
            </div>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleSubmit}
        title="تأیید نهایی صدور فاکتور"
        message="فاکتور پس از ثبت قابل ویرایش یا حذف نیست. لطفاً اطلاعات زیر را بررسی کنید:"
        details={
          <div className="invoice-summary-box" style={{ maxWidth: 'none' }}>
            <div className="summary-row">
              <span>نوع فاکتور</span>
              <strong>{INVOICE_KIND_LABELS[kind]}</strong>
            </div>
            <div className="summary-row">
              <span>طرف‌حساب</span>
              <strong>{selectedCustomer?.name || '—'}</strong>
            </div>
            <div className="summary-row">
              <span>تعداد ردیف‌ها</span>
              <span className="num fw-600">{lines.length}</span>
            </div>
            <div className="summary-row total">
              <span>مبلغ کل (تخمینی)</span>
              <span className="num text-gold">{formatRial(computed.grandTotal)}</span>
            </div>
            {creditWarning && (
              <div className="summary-row">
                <span className="text-danger">این فروش از سقف اعتبار مشتری می‌گذرد.</span>
              </div>
            )}
          </div>
        }
        confirmLabel="تأیید و ثبت نهایی"
        isPending={createMutation.isPending}
      />
    </>
  );
}
