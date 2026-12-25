import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listMovements, listStock, recordOpeningStock } from '../services/inventoryService';
import { queryKeys } from '../services/queryKeys';

export function useStockList(params = {}) {
  return useQuery({
    queryKey: queryKeys.inventory.stock(params),
    queryFn: () => listStock(params),
  });
}

export function useMovementsList(params) {
  return useQuery({
    queryKey: queryKeys.inventory.movements(params),
    queryFn: () => listMovements(params),
    placeholderData: keepPreviousData,
  });
}

export function useRecordOpeningStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: recordOpeningStock,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.inventory.all });
      qc.invalidateQueries({ queryKey: queryKeys.reports.inventory });
    },
  });
}
