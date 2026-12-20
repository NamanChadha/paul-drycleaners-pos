import { NavLink, Outlet } from 'react-router-dom'
import { Printer, Shirt, LayoutDashboard, ReceiptIndianRupee, Users, Settings2, ContactRound, Sofa } from 'lucide-react'

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/orders/new', label: 'New Order', icon: Shirt },
  { to: '/staff', label: 'Staff', icon: ContactRound },
  { to: '/sofas', label: 'Sofa Bookings', icon: Sofa },
  { to: '/orders', label: 'Orders', icon: ReceiptIndianRupee },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/printers', label: 'Printer Settings', icon: Printer },
  { to: '/settings', label: 'Settings', icon: Settings2 },
]

export function Layout() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <p className="brand-name">Paul Drycleaners</p>
          <h1>Counter</h1>
        </div>
        <nav>
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
                  {window.pos && <button className="button" onClick={() => location.reload()}>Lock POS</button>}
        </nav>
      </aside>
      <main className="main-panel">
        <Outlet />
      </main>
    </div>
  )
}
