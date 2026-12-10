// PROTOTYPE, throwaway (store-infra#320). B: no wizard; a checklist on the Dashboard home that
// opens the ordinary settings screens, in any order.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StepPanel } from "./panels";
import { blockers, missing, type Props, STEPS, type StepId } from "./state";

export function VariantB({ state, set }: Props) {
  const [open, setOpen] = useState<StepId | null>(null);
  const step = STEPS.find((s) => s.id === open);
  const done = STEPS.filter((s) => missing(s.id, state).length === 0).length;
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-56 shrink-0 space-y-1 border-border border-r bg-card p-3 md:block">
        <p className="pb-2 font-semibold">{state.name || "Yeni mağaza"}</p>
        <button
          type="button"
          className="block w-full rounded-md px-2 py-1 text-left hover:bg-accent"
          onClick={() => setOpen(null)}
        >
          Ana sayfa
        </button>
        {["Siparişler", "Ürünler", "Kategoriler", "Ayarlar", "Sayfalar", "Vitrin"].map((x) => (
          <span key={x} className="block px-2 py-1 text-muted-foreground">
            {x}
          </span>
        ))}
      </aside>
      <main className="min-w-0 flex-1 space-y-4 p-6">
        {step ? (
          <div className="max-w-2xl space-y-4">
            <p className="text-muted-foreground">
              <button type="button" className="underline" onClick={() => setOpen(null)}>
                Kurulum listesi
              </button>{" "}
              / {step.screen}
            </p>
            <h1 className="text-lg font-semibold">{step.title}</h1>
            <StepPanel id={step.id} state={state} set={set} />
            <Button onClick={() => setOpen(null)}>Kaydet</Button>
          </div>
        ) : (
          <>
            <h1 className="text-lg font-semibold">Ana sayfa</h1>
            <section className="max-w-3xl rounded-lg border border-border bg-card">
              <header className="border-border border-b p-4">
                <h2 className="font-semibold text-base">
                  {blockers(state).length === 0
                    ? "Mağazanız satışa açık ✓"
                    : "Mağazanız henüz sipariş almıyor"}
                </h2>
                <p className="text-muted-foreground">
                  {done} / {STEPS.length} tamam. İstediğiniz sırayla yapın.
                </p>
              </header>
              <ul className="divide-y divide-border">
                {STEPS.map((s) => {
                  const m = missing(s.id, state);
                  return (
                    <li key={s.id} className="flex items-center gap-3 p-4">
                      <span
                        className={`grid size-6 shrink-0 place-items-center rounded-full border ${m.length === 0 ? "border-emerald-600 bg-emerald-600 text-white" : "border-border"}`}
                      >
                        {m.length === 0 ? "✓" : ""}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">
                          {s.title}{" "}
                          {s.required && (
                            <span className="rounded bg-amber-100 px-1.5 text-amber-900 text-xs">
                              gerekli
                            </span>
                          )}
                        </span>
                        <span className="block text-muted-foreground">
                          {m.length ? `Eksik: ${m.join(", ")}` : s.blurb}
                        </span>
                      </span>
                      <Button
                        size="sm"
                        variant={m.length ? "default" : "outline"}
                        onClick={() => setOpen(s.id)}
                      >
                        {m.length ? "Yap" : "Düzenle"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
