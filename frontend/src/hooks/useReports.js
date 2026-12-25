import { useQuery } from '@tanstack/react-query';
import {
  getBalancesReport,
  getInventoryReport,
  getProfitLossReport,
  getSalesReport,
} from '../services/reportService';
import { getHealth } from '../services/authService';
import { queryKeys } from '../services/queryKeys';

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: getHealth,
    refetchInterval: 60_000,
    retry: false,
  });
}

export function useSalesReport(params, enabled = true) {
  return useQuery({
    queryKey: queryKeys.reports.sales(params),
    queryFn: () => getSalesReport(params),
    enabled,
  });
}

export function useProfitLossReport(params, enabled = true) {
  return useQuery({
    queryKey: queryKeys.reports.profitLoss(params),
    queryFn: () => getProfitLossReport(params),
    enabled,
  });
}

export function useInventoryReport(enabled = true) {
  return useQuery({
    queryKey: queryKeys.reports.inventory,
    queryFn: getInventoryReport,
    enabled,
  });
}

export function useBalancesReport(enabled = true) {
  return useQuery({
    queryKey: queryKeys.reports.balances,
    queryFn: getBalancesReport,
    enabled,
  });
}
