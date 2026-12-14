import type { Item } from '../types/models'

/**
 * Extracts the number of clothing pieces / tags per unit from a garment name.
 * Matches patterns like "2pc.", "3pc.", "4pc", "2 pc", "3 pcs", etc.
 * Defaults to 1 for standard single-piece garments.
 */
export function getGarmentPieceCount(garmentType: string): number {
  if (!garmentType) return 1
  const match = garmentType.match(/(?:^|[^0-9])(\d+)\s*-?\s*pcs?(?:\.|\b)/i)
  if (match) {
    const parsed = Number(match[1])
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) {
      return parsed
    }
  }
  return 1
}

/**
 * Total tags / clothing pieces for one order line item (quantity * pieces per unit).
 */
export function getItemTagCount(item: Pick<Item, 'garmentType' | 'quantity'>): number {
  const qty = Math.max(0, Number(item.quantity) || 0)
  return qty * getGarmentPieceCount(item.garmentType)
}

/**
 * Total tags / clothing pieces across an order's item list.
 */
export function getOrderTotalPieces(items: Array<Pick<Item, 'garmentType' | 'quantity'>>): number {
  return items.reduce((sum, item) => sum + getItemTagCount(item), 0)
}

export interface GarmentTag {
  key: string
  tagNumber: number
  totalTags: number
  orderNumber: number
  garmentType: string
  serviceType: string
  pieceLabel: string
  tagCode: string
}

/**
 * Expands all items in an order into individual printable tags,
 * accounting for both quantity and multi-piece garments (2pc., 3pc., 4pc., etc.).
 */
export function expandOrderTags(orderNumber: number, items: Item[]): GarmentTag[] {
  const totalTags = getOrderTotalPieces(items)
  const tags: GarmentTag[] = []
  let tagNumber = 0

  for (const item of items) {
    const qty = Math.max(1, Number(item.quantity) || 1)
    const pcsPerUnit = getGarmentPieceCount(item.garmentType)

    for (let u = 1; u <= qty; u++) {
      for (let p = 1; p <= pcsPerUnit; p++) {
        tagNumber += 1
        let pieceLabel = ''
        if (pcsPerUnit > 1 && qty > 1) {
          pieceLabel = `Set ${u}/${qty} · Pc ${p}/${pcsPerUnit}`
        } else if (pcsPerUnit > 1) {
          pieceLabel = `Pc ${p}/${pcsPerUnit}`
        } else if (qty > 1) {
          pieceLabel = `${u}/${qty}`
        }

        tags.push({
          key: `${item.id}-${u}-${p}`,
          tagNumber,
          totalTags,
          orderNumber,
          garmentType: item.garmentType,
          serviceType: item.serviceType,
          pieceLabel,
          tagCode: pcsPerUnit > 1 || qty > 1 ? `${item.tagCode}-${u}.${p}` : item.tagCode,
        })
      }
    }
  }

  return tags
}

