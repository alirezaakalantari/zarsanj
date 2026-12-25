import { Modal } from './Modal';

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'تأیید عملیات',
  message = '',
  details = null,
  confirmLabel = 'تأیید',
  cancelLabel = 'انصراف',
  variant = 'primary',
  isPending = false,
}) {
  return (
    <Modal
      open={open}
      onClose={isPending ? undefined : onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isPending}
            onClick={onClose}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${variant === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? 'در حال انجام...' : confirmLabel}
          </button>
        </>
      }
    >
      <div className="form-stack">
        {message && <p className="text-sm text-secondary">{message}</p>}
        {details}
      </div>
    </Modal>
  );
}
