import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPrice, getLatestPrice, listPrices } from '../services/priceService';
import { queryKeys } from '../services/queryKeys';

export function useLatestPrice(enabled = true) {
  return useQuery({
    queryKey: queryKeys.prices.latest,
    queryFn: getLatestPrice,
    enabled,
    staleTime: 30_000,
    retry: (count, err) => {
      // 404 means no price has been recorded yet — do not retry.
      if (err?.status === 404) return false;
      return count < 1;
    },
  });
}

export function usePricesHistory(params) {
  return useQuery({
    queryKey: queryKeys.prices.history(params),
    queryFn: () => listPrices(params),
    placeholderData: keepPreviousData,
  });
}

export function useCreatePrice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createPrice,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.prices.all });
      qc.invalidateQueries({ queryKey: queryKeys.customers.all });
    },
  });
}
