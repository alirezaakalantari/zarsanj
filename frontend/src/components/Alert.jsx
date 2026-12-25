import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

const ICONS = {
  danger: AlertCircle,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2,
};

export function Alert({ variant = 'info', children, action = null, className = '' }) {
  const Icon = ICONS[variant] || Info;
  return (
    <div className={`alert alert-${variant} ${className}`} role={variant === 'danger' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" />
      <div className="alert-content">{children}</div>
      {action}
    </div>
  );
}
