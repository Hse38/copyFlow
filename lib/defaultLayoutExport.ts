import type { OrgData } from '@/context/OrgDataContext'

const NODE_HEIGHT_DETAIL = 180
const VERTICAL_SPACING = 200
const PARENT_NODE_HEIGHT = 140
const EXPANSION_OFFSET_Y = 80

/**
 * Tüm koordinatörlerin (açık + kapalı) detay node'ları için varsayılan pozisyonları hesaplar.
 * "Varsayılanı indir" ile indirilen JSON'da her birimin detay pozisyonları da olsun diye kullanılır.
 */
export function getDefaultDetailPositionsForAllCoordinators(
  orgData: OrgData,
  basePositions: Record<string, { x: number; y: number }>
): Record<string, { x: number; y: number }> {
  const out: Record<string, { x: number; y: number }> = {}
  orgData.coordinators.forEach((coord) => {
    const coordId = coord.id
    const parentPos = basePositions[coordId] ?? coord.position ?? { x: 0, y: 850 }
    const defaultBaseX = parentPos.x
    let currentY = parentPos.y + PARENT_NODE_HEIGHT + EXPANSION_OFFSET_Y

    out[`detail-${coordId}-root`] = { x: defaultBaseX, y: currentY }
    currentY += NODE_HEIGHT_DETAIL + VERTICAL_SPACING

    const deputies = coord.deputies?.filter((d, i, arr) => arr.findIndex((x) => x.id === d.id) === i) || []
    deputies.forEach((dep) => {
      out[`detail-${coordId}-deputy-${dep.id}`] = { x: defaultBaseX, y: currentY }
      currentY += NODE_HEIGHT_DETAIL + VERTICAL_SPACING
    })

    const COORDS_HORIZONTAL = [
      'idari-isler',
      'yonetime-bagli-birimler',
      't3-girisim-merkezi',
      'egitim-arge',
      'deneyap-koordinatorlugu',
      'deneyap-kart',
      'kurumsal-iletisim'
    ]
    const useHorizontalSubUnits =
      COORDS_HORIZONTAL.includes(coordId) && coord.subUnits && coord.subUnits.length > 0
    if (useHorizontalSubUnits) {
      const subUnitCount = coord.subUnits.length
      const subUnitNodeWidth = 500
      const horizontalSpacing = 100
      const totalWidth = subUnitCount * subUnitNodeWidth + (subUnitCount - 1) * horizontalSpacing
      const startX = defaultBaseX - totalWidth / 2 + subUnitNodeWidth / 2
      coord.subUnits.forEach((sub, i) => {
        out[`detail-${coordId}-subunit-${sub.id}`] = {
          x: startX + i * (subUnitNodeWidth + horizontalSpacing),
          y: currentY,
        }
      })
      currentY += NODE_HEIGHT_DETAIL + VERTICAL_SPACING
    } else {
      coord.subUnits?.forEach((sub) => {
        out[`detail-${coordId}-subunit-${sub.id}`] = { x: defaultBaseX, y: currentY }
        currentY += NODE_HEIGHT_DETAIL + VERTICAL_SPACING
      })
    }

    coord.people?.forEach((p) => {
      const pid = p.id || `person-${String(p.name || '').replace(/\s/g, '-')}`
      out[`detail-${coordId}-person-${pid}`] = { x: defaultBaseX, y: currentY }
      currentY += NODE_HEIGHT_DETAIL + VERTICAL_SPACING
    })
  })
  return out
}
