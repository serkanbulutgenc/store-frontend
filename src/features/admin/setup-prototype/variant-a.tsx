// PROTOTYPE, throwaway (store-infra#320). A: full-screen linear stepper, no Dashboard around it.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StepPanel } from "./panels";
import { blockers, missing, type Props, STEPS } from "./state";

export function VariantA({ state, set }: Props) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const go = (next: number, skip = false) => {
    if (step) {
      set({
        visited: [...new Set([...state.visited, step.id])],
        skipped: skip
          ? [...new Set([...state.skipped, step.id])]
          : state.skipped.filter((x) => x !== step.id),
      });
    }
    setI(next);
  };
  const left = blockers(state);
  return (
    <div className="mx-auto max-w-xl space-y-6 px-4 py-10">
      <ol className="flex gap-1">
        {STEPS.map((s, n) => (
          <li key={s.id} className="flex-1">
            <button type="button" onClick={() => go(n)} className="w-full space-y-1 text-left">
              <span
                className={`block h-1.5 rounded ${n === i ? "bg-primary" : state.skipped.includes(s.id) ? "bg-amber-400" : state.visited.includes(s.id) ? "bg-emerald-600" : "bg-border"}`}
              />
              <span className="block truncate text-muted-foreground text-xs">{s.title}</span>
            </button>
          </li>
        ))}
      </ol>
      {step ? (
        <>
          <div>
            <p className="text-muted-foreground">
              Adım {i + 1} / {STEPS.length}
              {step.required && " · satışa açılmak için gerekli"}
            </p>
            <h1 className="text-2xl font-semibold">{step.title}</h1>
            <p className="text-muted-foreground">{step.blurb}</p>
          </div>
          <StepPanel id={step.id} state={state} set={set} />
          <div className="flex items-center justify-between border-border border-t pt-4">
            <Button variant="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>
              Geri
            </Button>
            <span className="flex gap-2">
              <Button variant="outline" onClick={() => go(i + 1, true)}>
                Sonra yaparım
              </Button>
              <Button disabled={missing(step.id, state).length > 0} onClick={() => go(i + 1)}>
                Kaydet ve devam
              </Button>
            </span>
          </div>
          {missing(step.id, state).length > 0 && (
            <p className="text-right text-muted-foreground">
              Eksik: {missing(step.id, state).join(", ")}
            </p>
          )}
        </>
      ) : (
        <div className="space-y-4">
          <h1 className="text-2xl font-semibold">
            {left.length === 0
              ? "Mağazanız satışa açık 🎉"
              : "Kurulum kaydedildi, satışa henüz açık değil"}
          </h1>
          {left.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between rounded-md border border-border bg-card p-3"
            >
              <span>
                <b>{s.title}</b>: {missing(s.id, state).join(", ")}
              </span>
              <Button size="sm" variant="outline" onClick={() => setI(STEPS.indexOf(s))}>
                Tamamla
              </Button>
            </div>
          ))}
          <Button>Yönetim paneline git</Button>
        </div>
      )}
    </div>
  );
}
