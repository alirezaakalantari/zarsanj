import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createInvoice, getInvoice, listInvoices } from '../services/invoiceService';
import { queryKeys } from '../services/queryKeys';

export function useInvoicesList(params) {
  return useQuery({
    queryKey: queryKeys.invoices.list(params),
    queryFn: () => listInvoices(params),
    placeholderData: keepPreviousData,
  });
}

export function useInvoice(id) {
  return useQuery({
    queryKey: queryKeys.invoices.detail(id),
    queryFn: () => getInvoice(id),
    enabled: Boolean(id),
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createInvoice,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: queryKeys.invoices.all });
      qc.invalidateQueries({ queryKey: queryKeys.inventory.all });
      if (created?.customer_id) {
        qc.invalidateQueries({ queryKey: queryKeys.customers.ledger(created.customer_id) });
      }
      qc.invalidateQueries({ queryKey: queryKeys.ledger.totals });
      qc.invalidateQueries({ queryKey: queryKeys.reports.all });
    },
  });
}
