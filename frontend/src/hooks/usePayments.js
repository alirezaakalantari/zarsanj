import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPayment, getPayment, listPayments, settleCheque } from '../services/paymentService';
import { queryKeys } from '../services/queryKeys';

export function usePaymentsList(params) {
  return useQuery({
    queryKey: queryKeys.payments.list(params),
    queryFn: () => listPayments(params),
    placeholderData: keepPreviousData,
  });
}

export function usePayment(id) {
  return useQuery({
    queryKey: queryKeys.payments.detail(id),
    queryFn: () => getPayment(id),
    enabled: Boolean(id),
  });
}

export const useCreatePayment = () => usePaymentMutation(createPayment);
export const useSettleCheque = () => usePaymentMutation(settleCheque);

function usePaymentMutation(mutationFn) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: queryKeys.payments.all });
      if (created?.invoice_id) {
        qc.invalidateQueries({ queryKey: queryKeys.invoices.detail(created.invoice_id) });
        qc.invalidateQueries({ queryKey: queryKeys.invoices.lists() });
      }
      if (created?.customer_id) {
        qc.invalidateQueries({ queryKey: queryKeys.customers.ledger(created.customer_id) });
      }
      qc.invalidateQueries({ queryKey: queryKeys.ledger.totals });
      qc.invalidateQueries({ queryKey: queryKeys.reports.balances });
    },
  });
}
