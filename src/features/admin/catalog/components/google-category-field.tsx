import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminApi } from "@/lib/api/clients";
import type { components } from "../../../../../api/specs/openapi-admin";

type Choice = components["schemas"]["GoogleCategoryChoiceOut"];

const MIN_TYPED = 2;
const WAIT_MS = 250;

/** Waits for the typing to pause before the value is used to search. */
function useSettled(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), WAIT_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/**
 * Picks a Google product category by searching Google's list as the Owner types. `value` is the
 * Category's own choice; `inherited` is what it takes from above while it has none.
 */
export function GoogleCategoryField({
  value,
  inheritedPath,
  disabled,
  onChange,
}: {
  value: Choice | null;
  inheritedPath: string | null;
  disabled: boolean;
  onChange: (choice: Choice | null) => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const q = useSettled(typed.trim());
  const found = useQuery({
    queryKey: ["admin", "google-categories", q],
    enabled: q.length >= MIN_TYPED,
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (
        await adminApi.GET("/api/admin/google-categories", {
          params: { query: { q } },
        })
      ).data as Choice[],
  });

  return (
    <div className="space-y-1 text-sm">
      <label htmlFor={id} className="font-medium">
        Google kategorisi
      </label>
      {value ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1">
          <span>Seçili: {value.path}</span>
          {!disabled && (
            <Button type="button" size="sm" variant="outline" onClick={() => onChange(null)}>
              Temizle
            </Button>
          )}
        </div>
      ) : (
        inheritedPath && <p className="text-muted-foreground">Devralındı: {inheritedPath}</p>
      )}
      <Input
        id={id}
        value={typed}
        disabled={disabled}
        placeholder="Ara, örn. elbise"
        onChange={(e) => setTyped(e.target.value)}
      />
      {typed.trim().length >= MIN_TYPED && found.data && (
        <ul className="max-h-48 overflow-auto rounded-md border border-border">
          {found.data.length === 0 && <li className="px-2 py-1">Eşleşme yok.</li>}
          {found.data.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="block w-full px-2 py-1 text-left hover:bg-muted"
                onClick={() => {
                  onChange(c);
                  setTyped("");
                }}
              >
                {c.path}
              </button>
            </li>
          ))}
        </ul>
      )}
      <span className="block text-xs text-muted-foreground">
        Alt kategoriler kendi seçimi yoksa bunu kullanır. Google'a ürün listesi gönderilirken
        kullanılır; boş bırakılabilir.
      </span>
    </div>
  );
}
