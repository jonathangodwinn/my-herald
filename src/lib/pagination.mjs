export function normalizeEditorZoom(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  // Values above 2 are treated as user-facing percentages (60..200).
  // Values from 0.6..2 are already CSS scale factors.
  const scale = number > 2 ? number / 100 : number;
  return Math.min(2, Math.max(0.6, scale));
}

export function calculatePageBreakSpacerHeight(top, nextBoundary, zoom = 1) {
  const scale = normalizeEditorZoom(zoom);
  if (!Number.isFinite(top) || !Number.isFinite(nextBoundary) || nextBoundary <= top) return 1;
  return Math.max(1, Math.round((nextBoundary - top) / scale - 1));
}

export function makePageBreakSequence({ insertBlankPage = false, hasTrailingContent = false } = {}) {
  if (!insertBlankPage || !hasTrailingContent) return ['pageBreak'];
  return ['pageBreak', 'paragraph', 'pageBreak'];
}

export function getPageFromVerticalPosition(y, boundaries, pageCount = boundaries.length + 1) {
  if (!Number.isFinite(y)) return 1;
  let page = 1;
  for (const boundary of boundaries || []) {
    if (!Number.isFinite(boundary)) continue;
    if (y > boundary + 1) page += 1;
    else break;
  }
  return Math.max(1, Math.min(page, Math.max(1, Number(pageCount) || 1)));
}

export function normalizePageTarget(target, pageCount) {
  const count = Math.max(1, Number(pageCount) || 1);
  return Math.min(count, Math.max(1, Math.trunc(Number(target) || 1)));
}
