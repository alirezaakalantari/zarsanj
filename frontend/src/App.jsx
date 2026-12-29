import { Route, Routes } from 'react-router-dom';
import { ProtectedRoute, RoleRoute } from './components/RouteGuards';
import { AppLayout } from './pagelayouts/AppLayout';
import { BalancesPage } from './pagelayouts/BalancesPage';
import { CustomerDetailPage } from './pagelayouts/CustomerDetailPage';
import { CustomersPage } from './pagelayouts/CustomersPage';
import { DashboardPage } from './pagelayouts/DashboardPage';
import { ExpensesPage } from './pagelayouts/ExpensesPage';
import { InventoryPage } from './pagelayouts/InventoryPage';
import { InvoiceCreatePage } from './pagelayouts/InvoiceCreatePage';
import { InvoiceDetailPage } from './pagelayouts/InvoiceDetailPage';
import { InvoicesPage } from './pagelayouts/InvoicesPage';
import { ItemsPage } from './pagelayouts/ItemsPage';
import { LoginPage } from './pagelayouts/LoginPage';
import { NotFoundPage } from './pagelayouts/NotFoundPage';
import { PaymentsPage } from './pagelayouts/PaymentsPage';
import { PricesPage } from './pagelayouts/PricesPage';
import { ReportsPage } from './pagelayouts/ReportsPage';
import { SignupPage } from './pagelayouts/SignupPage';
import { UsersPage } from './pagelayouts/UsersPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="items" element={<ItemsPage />} />
        <Route path="prices" element={<PricesPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="invoices" element={<InvoicesPage />} />
        <Route path="invoices/new" element={<InvoiceCreatePage />} />
        <Route path="invoices/:id" element={<InvoiceDetailPage />} />
        <Route path="payments" element={<PaymentsPage />} />

        <Route
          path="balances"
          element={
            <RoleRoute role="owner">
              <BalancesPage />
            </RoleRoute>
          }
        />
        <Route
          path="reports"
          element={
            <RoleRoute role="owner">
              <ReportsPage />
            </RoleRoute>
          }
        />
        <Route
          path="expenses"
          element={
            <RoleRoute role="owner">
              <ExpensesPage />
            </RoleRoute>
          }
        />
        <Route
          path="users"
          element={
            <RoleRoute role="owner">
              <UsersPage />
            </RoleRoute>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
