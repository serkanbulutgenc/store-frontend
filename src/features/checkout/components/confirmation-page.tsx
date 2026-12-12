import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import { CreateAccountOffer } from "@/features/account/components/create-account-offer";
import { formatTry } from "@/lib/format";
import { optionsText } from "@/lib/option-text";
import { cn } from "@/lib/utils";
import { type PlacedOrder, placedOrderKey } from "../queries";
import { OrderTotals } from "./order-totals";

export function ConfirmationPage() {
  const qc = useQueryClient();
  // Written by the checkout mutation; never fetched.
  const { data: order } = useQuery<PlacedOrder | undefined>({
    queryKey: placedOrderKey,
    queryFn: () => qc.getQueryData<PlacedOrder>(placedOrderKey),
    enabled: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });

  if (!order)
    return (
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-8">
        <h1 className="text-2xl font-semibold">Sipariş bilgisi bulunamadı</h1>
        <p>Siparişinizin ayrıntıları e-posta adresinize gönderilir.</p>
        <Link to="/" className={cn(buttonVariants())}>
          Ana sayfa
        </Link>
      </main>
    );

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold">Siparişiniz alındı</h1>
        <p className="mt-1">
          Sipariş numaranız: <strong>{order.number}</strong>. Onay e-postası {order.email} adresine
          gönderilir.
        </p>
      </div>

      {order.bank && <BankDetails bank={order.bank} total={order.total} />}
      {!order.bank && <p>Ödemeyi kapıda, teslimat sırasında yapacaksınız.</p>}

      <section aria-labelledby="items">
        <h2 id="items" className="mb-2 text-lg font-semibold">
          Sipariş özeti
        </h2>
        <ul className="divide-y divide-border">
          {order.lines.map((l) => (
            <li key={l.sku} className="flex justify-between gap-3 py-2">
              <span>
                {l.quantity} × {l.title}
                <span className="block text-muted-foreground">{optionsText(l.options)}</span>
              </span>
              <span>{formatTry(l.line_total)}</span>
            </li>
          ))}
        </ul>
        <OrderTotals order={order} />
      </section>

      <p>
        <Link
          to="/siparis-takip"
          search={{ t: order.tracking_token }}
          className="text-primary underline"
        >
          Siparişimi takip et
        </Link>{" "}
        <span className="text-muted-foreground">(bağlantı 30 gün geçerlidir)</span>
      </p>

      <CreateAccountOffer email={order.email} />

      <Link to="/" className={cn(buttonVariants({ variant: "outline" }))}>
        Alışverişe devam et
      </Link>
    </main>
  );
}

type Bank = NonNullable<PlacedOrder["bank"]>;

/** Where to send a Bank transfer: every account the Owner listed, in their order (any one will
 * do), then the Order number to write in the transfer. */
export function BankDetails({ bank, total }: { bank: Bank; total: string }) {
  return (
    <section
      aria-labelledby="bank"
      className="space-y-2 rounded-md border border-border bg-card p-4"
    >
      <h2 id="bank" className="text-lg font-semibold">
        Havale / EFT bilgileri
      </h2>
      {bank.accounts.length > 1 && (
        <p className="text-muted-foreground">Aşağıdaki hesaplardan birine gönderebilirsiniz.</p>
      )}
      <ul className="space-y-3">
        {bank.accounts.map((account) => (
          <li key={account.iban}>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">Banka</dt>
              <dd>{account.name}</dd>
              <dt className="text-muted-foreground">Hesap sahibi</dt>
              <dd>{account.account_holder}</dd>
              <dt className="text-muted-foreground">IBAN</dt>
              <dd className="font-mono">{account.iban}</dd>
            </dl>
          </li>
        ))}
      </ul>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4">
        <dt className="text-muted-foreground">Açıklama</dt>
        <dd className="font-mono">{bank.reference}</dd>
      </dl>
      <p className="text-muted-foreground">
        {formatTry(total)} tutarını 48 saat içinde gönderin ve açıklamaya sipariş numaranızı yazın.
        Aksi halde siparişiniz iptal edilir.
      </p>
    </section>
  );
}
