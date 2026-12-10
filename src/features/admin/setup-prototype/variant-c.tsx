// PROTOTYPE, throwaway (store-infra#320). C: one long page, every section visible, with a sticky
// rail that previews the store and counts what still blocks selling.
import { Button } from "@/components/ui/button";
import { StepPanel } from "./panels";
import { blockers, contrastOnWhite, missing, type Props, STEPS } from "./state";

export function VariantC({ state, set }: Props) {
  const left = blockers(state);
  const colour = contrastOnWhite(state.colour) < 4.5 ? "#18181b" : state.colour;
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-semibold">Mağazanızı kurun</h1>
          <p className="text-muted-foreground">
            Her bölüm ayrı kaydedilir. Boş bıraktıklarınızı sonra tamamlayabilirsiniz.
          </p>
        </header>
        {STEPS.map((s) => (
          <section
            key={s.id}
            id={`s-${s.id}`}
            className="scroll-mt-4 space-y-3 rounded-lg border border-border bg-card p-5"
          >
            <h2 className="font-semibold text-base">{s.title}</h2>
            <p className="text-muted-foreground">{s.blurb}</p>
            <StepPanel id={s.id} state={state} set={set} />
            <Button size="sm" variant="outline">
              Bu bölümü kaydet
            </Button>
          </section>
        ))}
      </div>
      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex items-center gap-2 p-3 text-white" style={{ background: colour }}>
            {state.logo && (
              <span className="grid size-6 place-items-center rounded bg-white/25">L</span>
            )}
            <b>{state.name || "Mağaza adı"}</b>
          </div>
          <div className="space-y-2 p-3">
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((n) => (
                <div key={n} className="aspect-[3/4] rounded bg-muted" />
              ))}
            </div>
            <div className="rounded p-2 text-center text-white" style={{ background: colour }}>
              Sepete ekle
            </div>
          </div>
        </div>
        <nav className="space-y-1 rounded-lg border border-border bg-card p-3">
          <p className="font-medium">
            {left.length === 0 ? "Satışa açık ✓" : `Satışa açılmak için ${left.length} bölüm kaldı`}
          </p>
          {STEPS.map((s) => {
            const ok = missing(s.id, state).length === 0;
            return (
              <a
                key={s.id}
                href={`#s-${s.id}`}
                className="flex justify-between rounded px-2 py-1 hover:bg-accent"
              >
                <span>{s.title}</span>
                <span
                  className={
                    ok
                      ? "text-emerald-700"
                      : s.required
                        ? "text-amber-700"
                        : "text-muted-foreground"
                  }
                >
                  {ok ? "✓" : s.required ? "gerekli" : "isteğe bağlı"}
                </span>
              </a>
            );
          })}
          <Button className="mt-2 w-full">Yönetim paneline git</Button>
        </nav>
      </aside>
    </div>
  );
}
