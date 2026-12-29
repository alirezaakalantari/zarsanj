import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createExpense, deleteExpense, listExpenses } from '../services/expenseService';
import { queryKeys } from '../services/queryKeys';

export function useExpensesList(params) {
  return useQuery({
    queryKey: queryKeys.expenses.list(params),
    queryFn: () => listExpenses(params),
    placeholderData: keepPreviousData,
  });
}

export const useCreateExpense = () => useExpenseMutation(createExpense);
export const useDeleteExpense = () => useExpenseMutation(deleteExpense);

function useExpenseMutation(mutationFn) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.expenses.all });
      qc.invalidateQueries({ queryKey: queryKeys.reports.all });
    },
  });
}
