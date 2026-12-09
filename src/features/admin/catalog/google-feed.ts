/** What the Google Product feed tells the Owner, in Turkish; the codes come from the API. */

const REASONS: Record<string, string> = {
  kept_out: "Google'dan hariç tutuldu",
  no_brand: "Marka yok",
  no_image: "Hazır fotoğraf yok",
  no_description: "Açıklama yok",
  no_gender: "Cinsiyet yok",
  no_age_group: "Yaş grubu yok",
  zero_price: "Fiyat sıfır",
};

const FLAGS: Record<string, string> = {
  zero_price: "Fiyat sıfır, akışa girmedi",
  missing_barcode: "Barkod yok",
  invalid_barcode: "Geçerli GTIN değil",
  barcode_not_sent: "Barkod Google'a gönderilmiyor",
  small_image: "Fotoğraf 500 pikselden küçük",
};

export const reasonLabel = (code: string) => REASONS[code] ?? code;

export function flagLabel(flag: { code: string; skus: string[] }) {
  const text = FLAGS[flag.code] ?? flag.code;
  return flag.skus.length > 0 ? `${text}: ${flag.skus.join(", ")}` : text;
}
