import { serviceFor } from '../utils/pricing'
import type { Item, Order } from '../types/models'
import { formatDayMonth } from '../utils/date'
import { expandOrderTags } from '../utils/garments'

export type TagLayoutMode = 'sheet' | 'roll'

export function TagPreview({
  order,
  items,
  layout = 'roll',
}: {
  order: Order
  items: Item[]
  layout?: TagLayoutMode
}) {
  const tags = expandOrderTags(order.orderNumber, items)
  const deliveryText = order.deliveryDate ? formatDayMonth(order.deliveryDate) : ''

  return (
    <section
      id="tag-print-area"
      className={layout === 'roll' ? 'tag-grid tag-roll-mode' : 'tag-grid tag-sheet-mode'}
      aria-label="Printable garment tags"
    >
      {tags.map((tag) => (
        <article key={tag.key} className="tag-card">
          <div className="tag-shop-name">{serviceFor(tag.garmentType, tag.serviceType) || tag.garmentType}</div>
          <div className="tag-order-no">#{tag.orderNumber}</div>
          <div className="tag-due-date">{deliveryText}</div>
          <div className="tag-fraction">
            {tag.tagNumber}/{tag.totalTags}
          </div>
        </article>
      ))}
    </section>
  )
}
