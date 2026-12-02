/** Helpers for memos that request urgent approval. */
export function getMemoUrgentDays(
  memo: { formData?: unknown } | null | undefined
): number | null {
  const formData = (memo?.formData || {}) as Record<string, unknown>;
  const days = Number(formData.__urgentDays);
  return Number.isFinite(days) && days > 0 ? days : null;
}

export function isUrgentMemo(memo: { formData?: unknown } | null | undefined): boolean {
  return getMemoUrgentDays(memo) !== null;
}
