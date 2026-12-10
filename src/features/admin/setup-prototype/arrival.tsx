// PROTOTYPE, throwaway (store-infra#320). The one-time link, the same for every variant (#317).
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function Arrival({ onDone }: { onDone: () => void }) {
  const [view, setView] = useState<"password" | "totp" | "dead">("password");
  return (
    <div className="mx-auto max-w-sm space-y-3 px-4 py-16">
      <p className="font-mono text-muted-foreground text-xs">
        magaza.ornek.com/admin/kurulum/…tek-kullanımlık…
      </p>
      {view === "password" && (
        <>
          <h1 className="text-lg font-semibold">Parolanızı belirleyin</h1>
          <p className="text-muted-foreground">Sahip hesabı: sahip@ornek.test</p>
          <Input type="password" placeholder="Parola" />
          <Input type="password" placeholder="Parola (tekrar)" />
          <Button className="w-full" onClick={() => setView("totp")}>
            Devam
          </Button>
        </>
      )}
      {view === "totp" && (
        <>
          <h1 className="text-lg font-semibold">İki adımlı doğrulama</h1>
          <p className="text-muted-foreground">
            Anahtarı doğrulama uygulamanıza ekleyin, sonra 6 haneli kodu yazın.
          </p>
          <code className="block rounded-md bg-muted p-2 font-mono">JBSW Y3DP EHPK 3PXP</code>
          <Input inputMode="numeric" placeholder="000000" />
          <Button className="w-full" onClick={onDone}>
            Doğrula ve kuruluma başla
          </Button>
        </>
      )}
      {view === "dead" && (
        <>
          <h1 className="text-lg font-semibold">Bu bağlantı artık geçerli değil</h1>
          <p>
            Süresi dolmuş ya da kullanılmış. Sunucuyu kuran kişi yeni bir bağlantı üretebilir.
            Hesabınızı kurduysanız giriş yapın.
          </p>
          <Button variant="outline">Giriş yap</Button>
        </>
      )}
      <button
        type="button"
        className="text-muted-foreground text-xs underline"
        onClick={() => setView(view === "dead" ? "password" : "dead")}
      >
        (prototip){" "}
        {view === "dead" ? "geçerli bağlantıya dön" : "süresi dolmuş bağlantı nasıl görünür?"}
      </button>
    </div>
  );
}
