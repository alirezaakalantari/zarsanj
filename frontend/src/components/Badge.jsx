import {
  CATEGORY_LABELS,
  CHEQUE_STATUS_LABELS,
  CUSTOMER_KIND_LABELS,
  INVOICE_KIND_LABELS,
  LEDGER_TYPE_LABELS,
  MOVEMENT_DIR_LABELS,
  PAYMENT_DIRECTION_SHORT,
  PAYMENT_METHOD_LABELS,
  ROLE_LABELS,
} from '../services/format';

export function Badge({ variant = 'neutral', children }) {
  return <span className={`badge badge-${variant}`}>{children}</span>;
}

export function InvoiceKindBadge({ kind }) {
  const variant = kind === 'sale' ? 'success' : kind === 'purchase' ? 'info' : 'warning';
  return <Badge variant={variant}>{INVOICE_KIND_LABELS[kind] || kind}</Badge>;
}

export function PaymentDirectionBadge({ direction }) {
  return (
    <Badge variant={direction === 'receive' ? 'success' : 'warning'}>
      {PAYMENT_DIRECTION_SHORT[direction] || direction}
    </Badge>
  );
}

export function PaymentMethodBadge({ method }) {
  return (
    <Badge variant={method === 'gold' ? 'gold' : 'neutral'}>
      {PAYMENT_METHOD_LABELS[method] || method}
    </Badge>
  );
}

export function ChequeStatusBadge({ status }) {
  const variant = status === 'cleared' ? 'success' : status === 'bounced' ? 'danger' : 'warning';
  return <Badge variant={variant}>{CHEQUE_STATUS_LABELS[status] || status}</Badge>;
}

export function CategoryBadge({ category }) {
  return <Badge variant="neutral">{CATEGORY_LABELS[category] || category}</Badge>;
}

export function CustomerKindBadge({ kind }) {
  return (
    <Badge variant={kind === 'supplier' ? 'info' : 'neutral'}>
      {CUSTOMER_KIND_LABELS[kind] || kind}
    </Badge>
  );
}

export function RoleBadge({ role }) {
  return (
    <Badge variant={role === 'owner' ? 'gold' : 'neutral'}>
      {ROLE_LABELS[role] || role}
    </Badge>
  );
}

export function MovementDirBadge({ direction }) {
  return (
    <Badge variant={direction === 'in' ? 'success' : 'danger'}>
      {MOVEMENT_DIR_LABELS[direction] || direction}
    </Badge>
  );
}

export function LedgerTypeBadge({ type }) {
  const variant =
    type === 'sale' || type === 'receive'
      ? 'success'
      : type === 'purchase'
        ? 'info'
        : 'warning';
  return <Badge variant={variant}>{LEDGER_TYPE_LABELS[type] || type}</Badge>;
}
