// PROTOTYPE, throwaway (store-infra#320). The fields of each step; the variants differ around them.
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { contrastOnWhite, PAGES, type Props, type StepId } from "./state";

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is the child
    <label className="block space-y-1">
      <span className="block font-medium">{label}</span>
      {children}
      {hint && <span className="block text-muted-foreground">{hint}</span>}
    </label>
  );
}

function Check({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex items-center gap-2 font-medium">
      <input
        type="checkbox"
        className="size-4 accent-primary"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function Store({ state, set }: Props) {
  const pale = contrastOnWhite(state.colour) < 4.5;
  return (
    <>
      <Row label="Mağaza adı">
        <Input value={state.name} onChange={(e) => set({ name: e.target.value })} />
      </Row>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => set({ logo: !state.logo })}>
          {state.logo ? "Logo yüklendi ✓" : "Logo yükle"}
        </Button>
        <Button type="button" variant="outline" onClick={() => set({ favicon: !state.favicon })}>
          {state.favicon ? "Favicon yüklendi ✓" : "Favicon yükle"}
        </Button>
      </div>
      <Row label="Vurgu rengi" hint="Diğer tonlar ve e-posta başlığı bu renkten türetilir.">
        <input
          type="color"
          value={state.colour}
          onChange={(e) => set({ colour: e.target.value })}
        />
      </Row>
      {pale && (
        <p role="alert" className="text-red-700">
          Bu renk beyaz üzerinde okunmayacak kadar açık; daha koyu bir renk seçin.
        </p>
      )}
      <Row
        label="Stok kodu öneki"
        hint="Örn. AUR. Sonradan değişirse yalnız yeni kodlar etkilenir."
      >
        <Input
          value={state.skuPrefix}
          onChange={(e) => set({ skuPrefix: e.target.value.toUpperCase() })}
        />
      </Row>
    </>
  );
}

function Seller({ state, set }: Props) {
  const fields = {
    title: "Unvan",
    tax: "Vergi no",
    address: "Adres",
    email: "E-posta",
    phone: "Telefon",
  } as const;
  return (
    <>
      {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
        <Row key={k} label={fields[k]}>
          <Input
            value={state.seller[k]}
            onChange={(e) => set({ seller: { ...state.seller, [k]: e.target.value } })}
          />
        </Row>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() =>
          set({
            seller: {
              title: "Örnek Ticaret",
              tax: "1234567890",
              address: "İzmir",
              email: "satis@ornek.test",
              phone: "0232 000 00 00",
            },
          })
        }
      >
        (prototip) örnek bilgilerle doldur
      </Button>
    </>
  );
}

function Goods({ state, set }: Props) {
  const packs = ["Giyim", "Elektronik", "Kozmetik", "Ev ve yaşam"];
  return (
    <>
      <p className="text-muted-foreground">
        Paket; kategoriler, ürün sınıfları ve seçenekler oluşturur. Boş başlayıp elle de
        ekleyebilirsiniz.
      </p>
      {packs.map((p) => (
        <Check
          key={p}
          label={p}
          checked={state.packs.includes(p)}
          onChange={(v) =>
            set({ packs: v ? [...state.packs, p] : state.packs.filter((x) => x !== p) })
          }
        />
      ))}
    </>
  );
}

function Payment({ state, set }: Props) {
  return (
    <>
      <Check label="Havale / EFT" checked={state.bankOn} onChange={(v) => set({ bankOn: v })} />
      {state.bankOn && (
        <Row label="IBAN">
          <Input
            value={state.iban}
            placeholder="TR.."
            onChange={(e) => set({ iban: e.target.value })}
          />
        </Row>
      )}
      <Check label="Kapıda ödeme" checked={state.codOn} onChange={(v) => set({ codOn: v })} />
      {state.codOn && (
        <Row label="Kapıda ödeme ücreti (₺)">
          <Input value={state.codFee} onChange={(e) => set({ codFee: e.target.value })} />
        </Row>
      )}
      {!state.bankOn && !state.codOn && (
        <p role="alert" className="text-red-700">
          En az bir yöntem açık olmalı.
        </p>
      )}
    </>
  );
}

function Legal({ state, set }: Props) {
  const noSeller = !state.name.trim() || !state.seller.title.trim();
  return (
    <>
      <p className="text-muted-foreground">
        Taslaklar mağaza adı ve satıcı bilgileriyle doldurulur. Hukuken kontrol edilmiş değildir;
        yayımlamak sizin kararınız.
      </p>
      {noSeller && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-amber-900">
          Mağaza adı veya satıcı bilgisi eksik: taslaklarda boşluk kalır.
        </p>
      )}
      <ul className="divide-y divide-border rounded-md border border-border bg-card">
        {PAGES.map((p) => {
          const on = state.pagesPublished.includes(p);
          return (
            <li key={p} className="flex items-center justify-between gap-2 p-2">
              <span>{p}</span>
              <span className="flex gap-1">
                <Button type="button" variant="ghost" size="sm">
                  Oku
                </Button>
                <Button
                  type="button"
                  variant={on ? "default" : "outline"}
                  size="sm"
                  onClick={() =>
                    set({
                      pagesPublished: on
                        ? state.pagesPublished.filter((x) => x !== p)
                        : [...state.pagesPublished, p],
                    })
                  }
                >
                  {on ? "Yayında ✓" : "Yayımla"}
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Shipping({ state, set }: Props) {
  const [totp, setTotp] = useState("");
  const [token, setToken] = useState("");
  return (
    <>
      {state.shippingConnected ? (
        <p className="rounded-md border border-border bg-muted p-2">
          Basit Kargo bağlı ✓{" "}
          <button
            type="button"
            className="underline"
            onClick={() => set({ shippingConnected: false, returnCarrier: "" })}
          >
            Bağlantıyı kes
          </button>
        </p>
      ) : (
        <div className="space-y-2 rounded-md border border-border bg-card p-3">
          <p className="font-medium">Basit Kargo'yu bağlayın (hesap kontrolü bekliyor: #324)</p>
          <Row label="API anahtarı">
            <Input value={token} onChange={(e) => setToken(e.target.value)} />
          </Row>
          <Row label="Doğrulama kodu (TOTP)">
            <Input inputMode="numeric" value={totp} onChange={(e) => setTotp(e.target.value)} />
          </Row>
          <Button
            type="button"
            disabled={!token || totp.length !== 6}
            onClick={() => set({ shippingConnected: true })}
          >
            Sına ve bağla
          </Button>
          <p className="text-muted-foreground">Prototip: herhangi bir anahtar ve 6 hane yeter.</p>
        </div>
      )}
      <Row
        label="Yedek kargo ücreti (₺)"
        hint="Servise ulaşılamazsa uygulanır. Satışa açılmak için zorunlu."
      >
        <Input value={state.fallbackFee} onChange={(e) => set({ fallbackFee: e.target.value })} />
      </Row>
      <Row
        label="İade kargo firması"
        hint={
          state.shippingConnected
            ? "Bağlı servisin firmalarından biri."
            : "Servis bağlanınca seçilir."
        }
      >
        <select
          className="h-9 w-full rounded-md border border-border bg-card px-2 disabled:opacity-50"
          disabled={!state.shippingConnected}
          value={state.returnCarrier}
          onChange={(e) => set({ returnCarrier: e.target.value })}
        >
          <option value="">Seçin</option>
          <option>Aras</option>
          <option>PTT</option>
          <option>Sürat</option>
        </select>
      </Row>
    </>
  );
}

const PANELS: Record<StepId, (p: Props) => ReactNode> = {
  store: Store,
  seller: Seller,
  goods: Goods,
  payment: Payment,
  legal: Legal,
  shipping: Shipping,
};

export function StepPanel({ id, ...props }: Props & { id: StepId }) {
  const Panel = PANELS[id];
  return (
    <div className="space-y-3">
      <Panel {...props} />
    </div>
  );
}
