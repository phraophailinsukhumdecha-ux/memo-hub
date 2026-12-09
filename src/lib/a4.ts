/** A4 portrait dimensions at the browser's default 96 dpi. */
export const A4_PAGE_WIDTH_MM = 210;
export const A4_PAGE_HEIGHT_MM = 297;
export const A4_PAGE_HEIGHT_PX = (A4_PAGE_HEIGHT_MM / 25.4) * 96;

/**
 * Estimate how many A4 pages a rendered memo needs.
 * A small tolerance absorbs sub-pixel rounding from `mm` units so a page that
 * exactly fills A4 is still counted as one page.
 */
export function estimateA4Pages(heightPx: number, tolerancePx = 4): number {
  if (!Number.isFinite(heightPx) || heightPx <= 0) return 1;
  return Math.max(1, Math.ceil((heightPx - tolerancePx) / A4_PAGE_HEIGHT_PX));
}
