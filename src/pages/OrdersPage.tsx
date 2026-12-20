import { serviceSuffix } from '../utils/pricing'
import { Link } from 'react-router-dom'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import {
  CheckSquare,
  Square,
  ChevronDown,
  ChevronUp,
  Printer,
  MessageSquare,
  CheckCircle2,
  Search,
  CalendarDays,
  Tag,
} from 'lucide-react'
import { subDays, format } from 'date-fns'
import { useShopStore } from '../store/useShopStore'
import type { Customer, Item, Order, Settings } from '../types/models'
import { formatDate, formatDateTime, todayIso } from '../utils/date'
import { getGarmentPieceCount, getItemTagCount, getOrderTotalPieces } from '../utils/garments'
import { formatMoney } from '../utils/money'
import { buildWhatsAppDeliveryUrl } from '../utils/whatsapp'

type OrdersTab = 'all' | 'search'

const SEARCH_PAGE_SIZE = 40

function getOrderDateKey(order: Order): string {
  return (order.receiptDate || order.createdAt || '').slice(0, 10)
}

interface OrderCardProps {
  order: Order
  customer: Customer | undefined
  orderItems: Item[]
  settings: Settings
  isExpanded: boolean
  onToggleExpand: (orderId: string) => void
  onChangeStatus: (orderId: string, nextStatus: 'pending' | 'ready' | 'delivered') => void
  onToggleItemDelivery: (itemId: string) => void
  onCancelOrder: (orderId: string) => void
  onRecordPayment: (order: Order) => void
}

function OrderCard({
  order,
  customer,
  orderItems,
  settings,
  isExpanded,
  onToggleExpand,
  onChangeStatus,
  onToggleItemDelivery,
  onCancelOrder,
  onRecordPayment,
}: OrderCardProps) {
  const deliveredCount = orderItems.filter((item) => item.isDelivered).length
  const totalPieces = getOrderTotalPieces(orderItems)
  const bookingTimeDisplay = order.orderTime
    ? `${formatDate(order.receiptDate)} · ${order.orderTime}`
    : formatDateTime(order.createdAt)

  return (
    <article className="card order-master-card">
      <div className="order-main-row">
        <div className="order-header-info">
          <span className="order-number-badge">#{order.orderNumber}</span>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>
              {customer?.name && !customer.name.startsWith('Customer (')
                ? customer.name
                : customer?.address || 'Walk-in Customer'}
            </h3>
            {customer?.name && !customer.name.startsWith('Customer (') && customer.address && (
              <p className="muted" style={{ margin: '2px 0', fontSize: '12px' }}>
                {customer.address}
              </p>
            )}
            <p className="muted" style={{ margin: '2px 0 0 0', fontSize: '13px' }}>
              {customer?.phone} · Booked: <strong>{bookingTimeDisplay}</strong>
            </p>
          </div>
        </div>

        <div className="order-dates-info">
          <div>
            <span className="muted">Due Date:</span>{' '}
            <strong>{formatDate(order.deliveryDate)}</strong>
          </div>
          <div className="muted" style={{ margin: 0 }}>
            {orderItems.length} {orderItems.length === 1 ? 'item' : 'items'} ·{' '}
            <strong>{totalPieces} {totalPieces === 1 ? 'pc' : 'pcs'}</strong>
          </div>
          {order.status === 'delivered' && order.deliveredAt && (
            <div className="delivered-timestamp-badge">
              <CheckCircle2 size={13} /> Delivered: {formatDateTime(order.deliveredAt)}
            </div>
          )}
        </div>

        <div className="order-money-info">
          <div>
            <span className="muted">Total:</span> <strong>{formatMoney(order.totalAmount)}</strong>
          </div>
          <div style={{ color: order.dueAmount > 0 ? '#b91c1c' : '#166534', fontWeight: 650 }}>
            {order.status === 'cancelled'
              ? 'Cancelled'
              : order.dueAmount > 0
                ? `Due: ${formatMoney(order.dueAmount)}`
                : 'Paid in full'}
          </div>
        </div>

        <div className="order-status-select-wrap">
          <select
            value={order.status}
            className={`status-pill status-${order.status}`}
            disabled={order.status === 'cancelled'}
            onChange={(event) => onChangeStatus(order.id, event.target.value as 'pending' | 'ready' | 'delivered')}
          >
            <option value="pending">Pending</option>
            <option value="ready">Ready</option>
            <option value="delivered">Delivered</option>
            {order.status === 'cancelled' && <option value="cancelled">Cancelled</option>}
          </select>
        </div>

        <div className="order-row-actions">
          <Link className="button" to={`/orders/${order.id}/print`}>
            <Printer size={15} /> Receipt
          </Link>
          <Link className="button compact-btn" to={`/orders/${order.id}/print#tag-print-section`} title={`Print ${totalPieces} tags`}>
            <Tag size={14} /> {totalPieces}
          </Link>
          {customer && (
            <button
              className="button whatsapp compact-btn"
              onClick={() =>
                window.open(buildWhatsAppDeliveryUrl(customer, order, settings, orderItems), '_blank', 'noopener,noreferrer')
              }
            >
              <MessageSquare size={15} /> WhatsApp
            </button>
          )}
          <Link className="button" to={`/orders/${order.id}/edit`}>Edit</Link>
          {order.status !== 'cancelled' && (
            <button
              className="button"
              onClick={() => {
                if (window.confirm(`Cancel receipt #${order.orderNumber}? This will preserve it in records.`)) {
                  onCancelOrder(order.id)
                }
              }}
            >
              Cancel
            </button>
          )}
          {order.dueAmount > 0 && order.status !== 'cancelled' && (
            <button className="button compact-pay" onClick={() => onRecordPayment(order)}>
              Pay Due
            </button>
          )}
          <button
            type="button"
            className="button icon-only-btn"
            onClick={() => onToggleExpand(order.id)}
            title={isExpanded ? 'Collapse items' : 'Expand items'}
          >
            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {/* Item-wise Delivery Checkpoints */}
      {isExpanded && (
        <div className="order-items-delivery-box">
          <div className="items-box-header">
            <span>
              Garments in Order ({deliveredCount}/{orderItems.length} delivered · {totalPieces} total pieces / tags)
            </span>
            <span data-guide="" className="muted" style={{ fontSize: '12px' }}>
              Click any item checkbox below to mark it delivered early with timestamp
            </span>
          </div>

          <div className="items-checklist-grid">
            {orderItems.map((item) => {
              const pcsPerUnit = getGarmentPieceCount(item.garmentType)
              const itemTags = getItemTagCount(item)
              return (
                <div
                  key={item.id}
                  className={`item-handover-pill ${item.isDelivered ? 'item-done' : 'item-pending'}`}
                  onClick={() => onToggleItemDelivery(item.id)}
                >
                  <button
                    type="button"
                    className="item-check-btn"
                    title={item.isDelivered ? 'Click to unmark' : 'Click to deliver item'}
                  >
                    {item.isDelivered ? (
                      <CheckSquare size={18} className="check-done-icon" />
                    ) : (
                      <Square size={18} className="check-pending-icon" />
                    )}
                  </button>
                  <div className="item-handover-details">
                    <span className="item-title">
                      {item.quantity} × {item.garmentType}{serviceSuffix(item.garmentType, item.serviceType)}
                      {pcsPerUnit > 1 ? ` · ${itemTags} pcs` : ''} — {formatMoney(item.totalPrice)}
                    </span>
                    {item.isDelivered ? (
                      <span className="item-delivery-time">
                        ✓ Handed Over: {formatDateTime(item.deliveredAt)}
                      </span>
                    ) : (
                      <span data-guide="" className="item-pending-text">Click to mark delivered</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </article>
  )
}

export function OrdersPage() {
  const { orders, customers, items, settings, updateOrderStatus, toggleItemDelivery, recordPayment, cancelOrder } = useShopStore()
  const [activeTab, setActiveTab] = useState<OrdersTab>('all')
  const [loadedPastDays, setLoadedPastDays] = useState(0)
  const [allStatusFilter, setAllStatusFilter] = useState('all')

  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [searchStatus, setSearchStatus] = useState('all')
  const [searchDate, setSearchDate] = useState('')
  const [searchLimit, setSearchLimit] = useState(SEARCH_PAGE_SIZE)

  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({})
  const searchInputRef = useRef<HTMLInputElement>(null)

  const today = todayIso()
  const yesterday = useMemo(() => format(subDays(new Date(), 1), 'yyyy-MM-dd'), [])

  // O(1) lookup maps to avoid repeated array scans
  const customersById = useMemo(() => {
    const map = new Map<string, Customer>()
    for (const c of customers) map.set(c.id, c)
    return map
  }, [customers])

  const itemsByOrderId = useMemo(() => {
    const map = new Map<string, Item[]>()
    for (const item of items) {
      const list = map.get(item.orderId)
      if (list) list.push(item)
      else map.set(item.orderId, [item])
    }
    return map
  }, [items])

  // Pre-group orders by date (sorted newest first within each day) for All Orders tab
  const { todayOrders, pastDatesSorted, ordersByPastDate } = useMemo(() => {
    const todayList: Order[] = []
    const pastMap = new Map<string, Order[]>()

    for (const order of orders) {
      const dateKey = getOrderDateKey(order)
      if (!dateKey || dateKey >= today) {
        todayList.push(order)
      } else {
        const bucket = pastMap.get(dateKey)
        if (bucket) bucket.push(order)
        else pastMap.set(dateKey, [order])
      }
    }

    const sortNewestFirst = (a: Order, b: Order) =>
      (b.createdAt || '').localeCompare(a.createdAt || '') || b.orderNumber - a.orderNumber

    todayList.sort(sortNewestFirst)
    for (const bucket of pastMap.values()) bucket.sort(sortNewestFirst)

    const pastDates = Array.from(pastMap.keys()).sort((a, b) => b.localeCompare(a))
    return { todayOrders: todayList, pastDatesSorted: pastDates, ordersByPastDate: pastMap }
  }, [orders, today])

  const visibleDateGroups = useMemo(() => {
    const filterByStatus = (list: Order[]) =>
      allStatusFilter === 'all' ? list : list.filter((order) => order.status === allStatusFilter)

    const groups: Array<{ dateKey: string; label: string; orders: Order[] }> = [
      {
        dateKey: today,
        label: `Today — ${formatDate(today)}`,
        orders: filterByStatus(todayOrders),
      },
    ]

    for (let i = 0; i < Math.min(loadedPastDays, pastDatesSorted.length); i += 1) {
      const dateKey = pastDatesSorted[i]
      const dayOrders = ordersByPastDate.get(dateKey) ?? []
      const label =
        dateKey === yesterday ? `Yesterday — ${formatDate(dateKey)}` : formatDate(dateKey)
      groups.push({
        dateKey,
        label,
        orders: filterByStatus(dayOrders),
      })
    }

    return groups
  }, [today, yesterday, todayOrders, pastDatesSorted, ordersByPastDate, loadedPastDays, allStatusFilter])

  const nextPastDate = loadedPastDays < pastDatesSorted.length ? pastDatesSorted[loadedPastDays] : null
  const nextPastDateCount = nextPastDate ? (ordersByPastDate.get(nextPastDate)?.length ?? 0) : 0

  // Pre-built search index so keystrokes never rebuild strings or scan customers/items
  const searchIndex = useMemo(() => {
    return orders.map((order) => {
      const customer = customersById.get(order.customerId)
      const orderItems = itemsByOrderId.get(order.id) ?? []
      const itemsText = orderItems.map((it) => `${it.garmentType} ${it.serviceType}`).join(' ')
      const searchBlob = [
        String(order.orderNumber),
        `#${order.orderNumber}`,
        `order #${order.orderNumber}`,
        `order ${order.orderNumber}`,
        customer?.name ?? '',
        customer?.phone ?? '',
        customer?.address ?? '',
        order.status,
        order.notes ?? '',
        itemsText,
      ]
        .join(' ')
        .toLowerCase()

      return { order, customer, orderItems, searchBlob }
    })
  }, [orders, customersById, itemsByOrderId])

  const hasSearchCriteria = Boolean(deferredQuery.trim() || searchStatus !== 'all' || searchDate)

  const searchResults = useMemo(() => {
    if (!hasSearchCriteria) return []
    const tokens = deferredQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/^#/, ''))
      .filter(Boolean)

    return searchIndex.filter(({ order, searchBlob }) => {
      if (searchStatus !== 'all' && order.status !== searchStatus) return false
      if (searchDate && getOrderDateKey(order) !== searchDate) return false
      if (tokens.length === 0) return true
      return tokens.every((token) => searchBlob.includes(token))
    })
  }, [hasSearchCriteria, deferredQuery, searchStatus, searchDate, searchIndex])

  const visibleSearchResults = useMemo(
    () => searchResults.slice(0, searchLimit),
    [searchResults, searchLimit],
  )

  const toggleExpand = (orderId: string) => {
    setExpandedOrders((prev) => ({ ...prev, [orderId]: !(prev[orderId] ?? true) }))
  }

  const toggleSearchExpand = (orderId: string, defaultExpanded: boolean) => {
    setExpandedOrders((prev) => ({ ...prev, [orderId]: !(prev[orderId] ?? defaultExpanded) }))
  }

  const changeStatus = (orderId: string, nextStatus: 'pending' | 'ready' | 'delivered') => {
    if (nextStatus !== 'delivered') return updateOrderStatus(orderId, nextStatus)
    const deliveredBy = window.prompt('Staff name handling delivery:', 'Counter Staff')
    if (deliveredBy === null) return
    const deliveryNote = window.prompt('Optional delivery note / customer signature name:') ?? ''
    updateOrderStatus(orderId, nextStatus, { deliveredBy, deliveryNote })
  }

  const handlePayDue = (order: Order) => {
    recordPayment({
      customerId: order.customerId,
      amountPaid: order.dueAmount,
      ordersCovered: [order.id],
      paymentMethod: 'cash',
    })
  }

  const switchToSearch = () => {
    setActiveTab('search')
    window.setTimeout(() => searchInputRef.current?.focus(), 0)
  }

  return (
    <section className="stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Orders & Handover</p>
          <h2>Orders</h2>
        </div>
        <Link className="button primary" to="/orders/new">
          + New Order
        </Link>
      </header>

      {/* Two Sections Switcher: All Orders (day-by-day) vs Search Order */}
      <div className="orders-section-tabs">
        <button
          type="button"
          className={`orders-tab-btn ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => setActiveTab('all')}
        >
          <CalendarDays size={16} />
          <span>All Orders</span>
          <span className="tab-count-badge">{todayOrders.length} today</span>
        </button>
        <button
          type="button"
          className={`orders-tab-btn ${activeTab === 'search' ? 'active' : ''}`}
          onClick={switchToSearch}
        >
          <Search size={16} />
          <span>Search Order</span>
          <span className="tab-count-badge">{orders.length} total</span>
        </button>
      </div>

      {/* ── SECTION 1: ALL ORDERS (Today first, then Yesterday, day-by-day via Show More) ── */}
      {activeTab === 'all' && (
        <div className="stack">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <p data-guide="" className="muted" style={{ margin: 0, fontSize: '13px' }}>
              Showing {visibleDateGroups.length} {visibleDateGroups.length === 1 ? 'day' : 'days'} (fast load).
              Click <strong>Show More</strong> at the bottom to load earlier days one by one.
            </p>
            <select value={allStatusFilter} onChange={(event) => setAllStatusFilter(event.target.value)}>
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="ready">Ready</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {visibleDateGroups.map((group) => (
            <div key={group.dateKey} className="orders-day-section">
              <div className="orders-day-header">
                <h3>{group.label}</h3>
                <span className="badge-pill">
                  {group.orders.length} {group.orders.length === 1 ? 'order' : 'orders'}
                </span>
              </div>

              {group.orders.length === 0 ? (
                <div className="card empty-state">
                  No {allStatusFilter === 'all' ? '' : `${allStatusFilter} `}orders on {group.label}.
                </div>
              ) : (
                <div className="orders-cards-list">
                  {group.orders.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      customer={customersById.get(order.customerId)}
                      orderItems={itemsByOrderId.get(order.id) ?? []}
                      settings={settings}
                      isExpanded={expandedOrders[order.id] ?? true}
                      onToggleExpand={toggleExpand}
                      onChangeStatus={changeStatus}
                      onToggleItemDelivery={toggleItemDelivery}
                      onCancelOrder={cancelOrder}
                      onRecordPayment={handlePayDue}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}

          {nextPastDate ? (
            <div className="show-more-day-bar">
              <button
                type="button"
                className="button primary"
                onClick={() => setLoadedPastDays((count) => count + 1)}
              >
                Show More —{' '}
                {nextPastDate === yesterday
                  ? `Yesterday (${formatDate(nextPastDate)})`
                  : formatDate(nextPastDate)}{' '}
                ({nextPastDateCount} {nextPastDateCount === 1 ? 'order' : 'orders'})
              </button>
            </div>
          ) : (
            pastDatesSorted.length > 0 && (
              <p className="muted" style={{ textAlign: 'center', margin: '6px 0' }}>
                All {orders.length} orders loaded.
              </p>
            )
          )}
        </div>
      )}

      {/* ── SECTION 2: SEARCH ORDER (Indexed instant search across full history) ── */}
      {activeTab === 'search' && (
        <div className="stack">
          <div className="toolbar">
            <input
              ref={searchInputRef}
              placeholder="Search by order #, customer name, phone, address, or garment..."
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setSearchLimit(SEARCH_PAGE_SIZE)
              }}
            />
            <select
              value={searchStatus}
              onChange={(event) => {
                setSearchStatus(event.target.value)
                setSearchLimit(SEARCH_PAGE_SIZE)
              }}
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="ready">Ready</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <input
              type="date"
              value={searchDate}
              onChange={(event) => {
                setSearchDate(event.target.value)
                setSearchLimit(SEARCH_PAGE_SIZE)
              }}
              aria-label="Filter by receipt date"
            />
            {(query || searchStatus !== 'all' || searchDate) && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  setQuery('')
                  setSearchStatus('all')
                  setSearchDate('')
                  setSearchLimit(SEARCH_PAGE_SIZE)
                }}
              >
                Clear
              </button>
            )}
          </div>

          {!hasSearchCriteria ? (
            <div className="card empty-state search-prompt-card">
              <Search size={22} style={{ color: '#64748b' }} />
              <div>
                <strong>Search across all {orders.length} orders</strong>
                <p data-guide="" className="muted" style={{ margin: '4px 0 0 0' }}>
                  Type an order #, customer name, phone number, address, or garment — or choose a status/date above.
                </p>
              </div>
            </div>
          ) : searchResults.length === 0 ? (
            <div className="card empty-state">No matching orders found.</div>
          ) : (
            <div className="stack">
              <div className="row between">
                <span className="muted" style={{ margin: 0, fontSize: '13px' }}>
                  Found <strong>{searchResults.length}</strong> matching{' '}
                  {searchResults.length === 1 ? 'order' : 'orders'}
                  {searchResults.length > visibleSearchResults.length
                    ? ` (showing first ${visibleSearchResults.length})`
                    : ''}
                </span>
              </div>

              <div className="orders-cards-list">
                {visibleSearchResults.map(({ order, customer, orderItems }) => {
                  const defaultExpanded = searchResults.length <= 5
                  return (
                    <OrderCard
                      key={order.id}
                      order={order}
                      customer={customer}
                      orderItems={orderItems}
                      settings={settings}
                      isExpanded={expandedOrders[order.id] ?? defaultExpanded}
                      onToggleExpand={(id) => toggleSearchExpand(id, defaultExpanded)}
                      onChangeStatus={changeStatus}
                      onToggleItemDelivery={toggleItemDelivery}
                      onCancelOrder={cancelOrder}
                      onRecordPayment={handlePayDue}
                    />
                  )
                })}
              </div>

              {searchResults.length > visibleSearchResults.length && (
                <div className="show-more-day-bar">
                  <button
                    type="button"
                    className="button"
                    onClick={() => setSearchLimit((prev) => prev + SEARCH_PAGE_SIZE)}
                  >
                    Show More Results ({searchResults.length - visibleSearchResults.length} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
