import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCustomer,
  deleteCustomer,
  getCustomer,
  getCustomerLedger,
  getLedgerTotals,
  listCustomers,
  updateCustomer,
} from '../services/customerService';
import { queryKeys } from '../services/queryKeys';

export function useCustomersList(params) {
  return useQuery({
    queryKey: queryKeys.customers.list(params),
    queryFn: () => listCustomers(params),
    placeholderData: keepPreviousData,
  });
}

export function useCustomer(id) {
  return useQuery({
    queryKey: queryKeys.customers.detail(id),
    queryFn: () => getCustomer(id),
    enabled: Boolean(id),
  });
}

export function useCustomerLedger(id) {
  return useQuery({
    queryKey: queryKeys.customers.ledger(id),
    queryFn: () => getCustomerLedger(id),
    enabled: Boolean(id),
  });
}

export function useLedgerTotals(enabled = true) {
  return useQuery({
    queryKey: queryKeys.ledger.totals,
    queryFn: getLedgerTotals,
    enabled,
  });
}

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createCustomer,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.customers.all });
      qc.invalidateQueries({ queryKey: queryKeys.ledger.totals });
    },
  });
}

export function useUpdateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateCustomer,
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: queryKeys.customers.all });
      if (data?.id) {
        qc.invalidateQueries({ queryKey: queryKeys.customers.detail(data.id) });
      }
      qc.invalidateQueries({ queryKey: queryKeys.ledger.totals });
      qc.invalidateQueries({ queryKey: queryKeys.reports.balances });
    },
  });
}

export function useDeleteCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteCustomer,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.customers.all });
      qc.invalidateQueries({ queryKey: queryKeys.ledger.totals });
      qc.invalidateQueries({ queryKey: queryKeys.reports.balances });
    },
  });
}
