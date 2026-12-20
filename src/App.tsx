import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthGate } from './components/AuthGate'
import { Layout } from './components/Layout'
import { CustomersPage } from './pages/CustomersPage'
import { DashboardPage } from './pages/DashboardPage'
import { NewOrderPage } from './pages/NewOrderPage'
import { OrdersPage } from './pages/OrdersPage'
import { PrintPage } from './pages/PrintPage'
import { PrinterSettings } from './pages/PrinterSettings'
import { SettingsPage } from './pages/SettingsPage'
import { StaffPage } from './pages/StaffPage'
import { SofaBookingsPage } from './pages/SofaBookingsPage'

import { useShopStore } from './store/useShopStore'
export default function App() {
  const guides = useShopStore(state => state.settings.showGuides ?? true)
  return (
    <AuthGate>
      <div className={guides ? undefined : "hide-guides"}><BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/orders/new" element={<NewOrderPage />} />
            <Route path="/orders/:orderId/edit" element={<NewOrderPage />} />
            <Route path="/staff" element={<StaffPage />} />
            <Route path="/sofas" element={<SofaBookingsPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:orderId/print" element={<PrintPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/printers" element={<PrinterSettings />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </BrowserRouter></div>
    </AuthGate>
  )
}
