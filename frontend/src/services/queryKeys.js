export const queryKeys = {
  health: ['health'],
  auth: {
    me: ['auth', 'me'],
  },
  customers: {
    all: ['customers'],
    lists: () => ['customers', 'list'],
    list: (params) => ['customers', 'list', params],
    lookup: ['customers', 'lookup'],
    detail: (id) => ['customers', 'detail', String(id)],
    ledger: (id) => ['customers', 'ledger', String(id)],
  },
  items: {
    all: ['items'],
    lists: () => ['items', 'list'],
    list: (params) => ['items', 'list', params],
    lookup: ['items', 'lookup'],
    detail: (id) => ['items', 'detail', String(id)],
  },
  prices: {
    all: ['prices'],
    latest: ['prices', 'latest'],
    auto: ['prices', 'auto'],
    history: (params) => ['prices', 'history', params],
  },
  inventory: {
    all: ['inventory'],
    stock: (params) => ['inventory', 'stock', params],
    movements: (params) => ['inventory', 'movements', params],
  },
  invoices: {
    all: ['invoices'],
    lists: () => ['invoices', 'list'],
    list: (params) => ['invoices', 'list', params],
    detail: (id) => ['invoices', 'detail', String(id)],
  },
  payments: {
    all: ['payments'],
    lists: () => ['payments', 'list'],
    list: (params) => ['payments', 'list', params],
    detail: (id) => ['payments', 'detail', String(id)],
  },
  expenses: {
    all: ['expenses'],
    list: (params) => ['expenses', 'list', params],
  },
  users: ['users'],
  ledger: {
    totals: ['ledger', 'totals'],
  },
  reports: {
    all: ['reports'],
    sales: (params) => ['reports', 'sales', params],
    profitLoss: (params) => ['reports', 'profit-loss', params],
    inventory: ['reports', 'inventory'],
    balances: ['reports', 'balances'],
  },
};
