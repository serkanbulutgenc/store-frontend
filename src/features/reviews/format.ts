/** "4,5" for the Turkish locale. */
export const formatAverage = (value: number) =>
  value.toLocaleString("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** The average and count of published ratings, or null when there are none. The product page and
 * the search engines' structured data both read it, so they cannot disagree. */
export function ratingSummary(p: {
  rating_average: number | null;
  rating_count: number;
}): { average: number; count: number } | null {
  if (p.rating_average === null || p.rating_count <= 0) return null;
  return { average: p.rating_average, count: p.rating_count };
}

export const REVIEW_STATUS_LABELS: Record<string, string> = {
  pending: "Onay bekliyor",
  published: "Yayında",
  rejected: "Reddedildi",
};
export const reviewStatusLabel = (s: string) => REVIEW_STATUS_LABELS[s] ?? s;
export const BODY_MAX = 2000;
