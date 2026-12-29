import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPrice, fetchMarketPrice, getAutoPrice, getLatestPrice, listPrices, setAutoPrice } from '../services/priceService';
import { queryKeys } from '../services/queryKeys';

export function useLatestPrice(enabled = true) {
  return useQuery({
    queryKey: queryKeys.prices.latest,
    queryFn: getLatestPrice,
    enabled,
    staleTime: 30_000,
    // The server updates the price by itself; a new shop gets its first one within seconds.
    refetchInterval: (query) => (query.state.data ? 60_000 : 5_000),
    retry: (count, err) => {
      // 404 means no price has been recorded yet — do not retry.
      if (err?.status === 404) return false;
      return count < 1;
    },
  });
}

export function useAutoPrice() {
  return useQuery({ queryKey: queryKeys.prices.auto, queryFn: getAutoPrice });
}

export function usePricesHistory(params) {
  return useQuery({
    queryKey: queryKeys.prices.history(params),
    queryFn: () => listPrices(params),
    placeholderData: keepPreviousData,
  });
}

function useRecordPrice(mutationFn) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.prices.all });
      qc.invalidateQueries({ queryKey: queryKeys.customers.all });
    },
  });
}

export const useCreatePrice = () => useRecordPrice(createPrice);

export const useSetAutoPrice = () => useRecordPrice(setAutoPrice);

export const useFetchMarketPrice = () => useRecordPrice(fetchMarketPrice);
