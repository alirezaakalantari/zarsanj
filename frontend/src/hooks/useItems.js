import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createItem, deleteItem, getItem, listItems, updateItem } from '../services/itemService';
import { queryKeys } from '../services/queryKeys';

export function useItemsList(params) {
  return useQuery({
    queryKey: queryKeys.items.list(params),
    queryFn: () => listItems(params),
    placeholderData: keepPreviousData,
  });
}

export function useItem(id) {
  return useQuery({
    queryKey: queryKeys.items.detail(id),
    queryFn: () => getItem(id),
    enabled: Boolean(id),
  });
}

export function useCreateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createItem,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.items.all });
      qc.invalidateQueries({ queryKey: queryKeys.inventory.all });
    },
  });
}

export function useUpdateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateItem,
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: queryKeys.items.all });
      if (data?.id) {
        qc.invalidateQueries({ queryKey: queryKeys.items.detail(data.id) });
      }
      qc.invalidateQueries({ queryKey: queryKeys.inventory.all });
      qc.invalidateQueries({ queryKey: queryKeys.reports.inventory });
    },
  });
}

export function useDeleteItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteItem,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.items.all });
      qc.invalidateQueries({ queryKey: queryKeys.inventory.all });
    },
  });
}
