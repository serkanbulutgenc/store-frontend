// PROTOTYPE, throwaway (store-infra#320). Stub state in memory; reload wipes it.
export type State = {
  name: string;
  logo: boolean;
  favicon: boolean;
  colour: string;
  seller: { title: string; tax: string; address: string; email: string; phone: string };
  bankOn: boolean;
  iban: string;
  codOn: boolean;
  codFee: string;
  skuPrefix: string;
  packs: string[];
  pagesPublished: string[];
  shippingConnected: boolean;
  fallbackFee: string;
  returnCarrier: string;
  skipped: string[];
  visited: string[];
};

export const initialState: State = {
  name: "",
  logo: false,
  favicon: false,
  colour: "#1f4d45",
  seller: { title: "", tax: "", address: "", email: "", phone: "" },
  bankOn: true,
  iban: "",
  codOn: true,
  codFee: "0",
  skuPrefix: "",
  packs: [],
  pagesPublished: [],
  shippingConnected: false,
  fallbackFee: "",
  returnCarrier: "",
  skipped: [],
  visited: [],
};

export const PAGES = [
  "Mesafeli satış sözleşmesi",
  "Ön bilgilendirme formu",
  "İade ve cayma",
  "Gizlilik ve KVKK",
];

export type StepId = "store" | "seller" | "goods" | "payment" | "legal" | "shipping";

export type Step = {
  id: StepId;
  title: string;
  blurb: string;
  /** Blocks "open for orders". */
  required: boolean;
  /** Where the same fields live after setup. */
  screen: string;
};

export const STEPS: Step[] = [
  {
    id: "store",
    title: "Mağaza kimliği",
    blurb: "Ad, logo, renk ve stok kodu öneki",
    required: false,
    screen: "Ayarlar > Mağaza",
  },
  {
    id: "seller",
    title: "Satıcı bilgileri",
    blurb: "Yasal metinlerde ve faturada görünür",
    required: true,
    screen: "Ayarlar > Satıcı bilgileri",
  },
  {
    id: "goods",
    title: "Ne satıyorsunuz?",
    blurb: "Hazır paketler (taslak: #318 karar bekliyor)",
    required: false,
    screen: "Ürün sınıfları ve Kategoriler",
  },
  {
    id: "payment",
    title: "Ödeme yöntemleri",
    blurb: "Havale/EFT ve kapıda ödeme",
    required: true,
    screen: "Ayarlar > Ödeme",
  },
  {
    id: "legal",
    title: "Yasal sayfalar",
    blurb: "Taslakları okuyup yayımlayın",
    required: true,
    screen: "Sayfalar",
  },
  {
    id: "shipping",
    title: "Kargo",
    blurb: "Kargo servisi, yedek ücret, iade firması",
    required: true,
    screen: "Ayarlar > Kargo",
  },
];

/** What a step still lacks; empty means done. */
export function missing(id: StepId, s: State): string[] {
  const m: string[] = [];
  if (id === "store") {
    if (!s.name.trim()) m.push("Mağaza adı");
    if (!s.skuPrefix.trim()) m.push("Stok kodu öneki");
  }
  if (id === "seller") {
    if (Object.values(s.seller).some((v) => !v.trim())) m.push("Satıcı bilgileri");
  }
  if (id === "goods" && s.packs.length === 0) m.push("Paket seçimi");
  if (id === "payment") {
    if (!s.bankOn && !s.codOn) m.push("En az bir ödeme yöntemi");
    if (s.bankOn && !s.iban.trim()) m.push("Banka hesabı");
  }
  if (id === "legal" && s.pagesPublished.length < PAGES.length)
    m.push(`${PAGES.length - s.pagesPublished.length} sayfa yayımlanmadı`);
  if (id === "shipping") {
    if (!s.shippingConnected) m.push("Kargo servisi");
    if (!s.fallbackFee.trim()) m.push("Yedek kargo ücreti");
  }
  return m;
}

export const blockers = (s: State) =>
  STEPS.filter((step) => step.required && missing(step.id, s).length > 0);

/** Contrast of the accent against white; below 4.5 the colour is refused (#317). */
export function contrastOnWhite(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

export type Props = { state: State; set: (patch: Partial<State>) => void };
