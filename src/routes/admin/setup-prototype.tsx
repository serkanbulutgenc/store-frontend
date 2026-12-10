// PROTOTYPE, throwaway (store-infra#320): three setup wizard layouts on /admin/setup-prototype,
// switched with ?variant=A|B|C. No API calls, no sign-in. Never merge.
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Arrival } from "@/features/admin/setup-prototype/arrival";
import { initialState, type State } from "@/features/admin/setup-prototype/state";
import { VariantA } from "@/features/admin/setup-prototype/variant-a";
import { VariantB } from "@/features/admin/setup-prototype/variant-b";
import { VariantC } from "@/features/admin/setup-prototype/variant-c";

const VARIANTS = {
  A: { name: "Adım adım sihirbaz", Screen: VariantA },
  B: { name: "Panelde kontrol listesi", Screen: VariantB },
  C: { name: "Tek sayfa + önizleme", Screen: VariantC },
};
type Key = keyof typeof VARIANTS;
const KEYS = Object.keys(VARIANTS) as Key[];

export const Route = createFileRoute("/admin/setup-prototype")({
  validateSearch: (s: Record<string, unknown>): { variant?: Key } =>
    KEYS.includes(s.variant as Key) ? { variant: s.variant as Key } : {},
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: Prototype,
});

function Prototype() {
  const { variant = "A" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [state, setState] = useState<State>(initialState);
  const [arrived, setArrived] = useState(false);
  const [showState, setShowState] = useState(false);
  const { name, Screen } = VARIANTS[variant];

  const step = (by: number) => {
    const next = KEYS[(KEYS.indexOf(variant) + by + KEYS.length) % KEYS.length] ?? "A";
    void navigate({ search: { variant: next }, replace: true });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="pb-20">
      {arrived ? (
        <Screen state={state} set={(patch) => setState((s) => ({ ...s, ...patch }))} />
      ) : (
        <Arrival onDone={() => setArrived(true)} />
      )}
      <div className="fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full bg-fuchsia-700 px-4 py-2 text-white shadow-lg">
        <button type="button" aria-label="Önceki" onClick={() => step(-1)}>
          ←
        </button>
        <b>
          {variant}: {name}
        </b>
        <button type="button" aria-label="Sonraki" onClick={() => step(1)}>
          →
        </button>
        <button type="button" className="underline" onClick={() => setArrived(!arrived)}>
          {arrived ? "bağlantı ekranı" : "atla"}
        </button>
        <button type="button" className="underline" onClick={() => setShowState(!showState)}>
          durum
        </button>
      </div>
      {showState && (
        <pre className="fixed right-3 bottom-16 z-50 max-h-[60vh] overflow-auto rounded-md border border-border bg-card p-3 text-xs shadow-lg">
          {JSON.stringify(state, null, 2)}
        </pre>
      )}
    </div>
  );
}
