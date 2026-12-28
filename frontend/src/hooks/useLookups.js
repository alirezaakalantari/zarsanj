import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listCustomers } from '../services/customerService';
import { listItems } from '../services/itemService';
import { queryKeys } from '../services/queryKeys';

// The API caps a page at 200, and dropdowns need every entry.
async function listAll(list) {
  const first = await list({ limit: 200, offset: 0 });
  const data = [...first.data];
  while (data.length < first.total) {
    const next = await list({ limit: 200, offset: data.length });
    if (!next.data.length) break;
    data.push(...next.data);
  }
  return { ...first, data };
}

/**
 * Provides cached ID -> entity lookup maps for list endpoints that only return
 * customer_id / item_id (e.g. invoices, payments, movements, invoice lines).
 * Falls back to "#id" for entries that are not loaded.
 */
export function useCustomerLookup(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.customers.lookup,
    queryFn: () => listAll(listCustomers),
    staleTime: 60_000,
    enabled,
  });

  const byId = useMemo(() => {
    const map = new Map();
    for (const c of query.data?.data || []) {
      map.set(c.id, c);
    }
    return map;
  }, [query.data]);

  const getCustomerName = (id) => {
    if (!id) return '—';
    return byId.get(id)?.name || `مشتری #${id}`;
  };

  return {
    ...query,
    customers: query.data?.data || [],
    total: query.data?.total || 0,
    byId,
    getCustomerName,
  };
}

export function useItemLookup(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.items.lookup,
    queryFn: () => listAll(listItems),
    staleTime: 60_000,
    enabled,
  });

  const byId = useMemo(() => {
    const map = new Map();
    for (const it of query.data?.data || []) {
      map.set(it.id, it);
    }
    return map;
  }, [query.data]);

  const getItemName = (id) => {
    if (!id) return '—';
    return byId.get(id)?.name || `کالا #${id}`;
  };

  return {
    ...query,
    items: query.data?.data || [],
    total: query.data?.total || 0,
    byId,
    getItemName,
  };
}
