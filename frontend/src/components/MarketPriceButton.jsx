import { useFetchMarketPrice } from '../hooks/usePrices';
import { useToast } from '../hooks/useToast';
import { formatRial, localizeErrorMessage } from '../services/format';

export function MarketPriceButton({ className = 'btn btn-primary' }) {
  const toast = useToast();
  const { mutate, isPending } = useFetchMarketPrice();
  return (
    <button
      type="button"
      className={className}
      disabled={isPending}
      onClick={() =>
        mutate(undefined, {
          onSuccess: (p) => toast.success(`قیمت بازار ثبت شد: ${formatRial(p.price18_per_gram)} برای هر گرم 18 عیار.`),
          onError: (err) => toast.error(localizeErrorMessage(err)),
        })
      }
    >
      {isPending ? 'در حال دریافت...' : 'دریافت قیمت روز بازار'}
    </button>
  );
}
