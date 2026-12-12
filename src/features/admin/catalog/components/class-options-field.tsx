import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { MAX_PICKS, type Pick, parsePicks, pickable, withPhotoOption } from "../option-picks";
import type { OptionOut } from "../queries";

type Bound = { value: string; onChange: (e: { target: { value: string } }) => void };

/** The zero to three Options of a Product class, in order; one may change the Photos. */
export function ClassOptionsField({
  bound,
  options,
  disabled,
}: {
  bound: Bound;
  options: OptionOut[];
  disabled: boolean;
}) {
  const picks = parsePicks(bound.value);
  const set = (next: Pick[]) => bound.onChange({ target: { value: JSON.stringify(next) } });
  const free = pickable(options, picks);
  const move = (i: number, by: number) => {
    const next = [...picks];
    [next[i], next[i + by]] = [next[i + by] as Pick, next[i] as Pick];
    set(next);
  };
  return (
    <div className="space-y-2">
      {picks.length === 0 && (
        <p className="text-muted-foreground">
          Seçenek yok: ürünün tek bir varyantı olur ve otomatik oluşturulur.
        </p>
      )}
      {picks.map((p, i) => (
        <div key={p.option_id} className="flex flex-wrap items-center gap-2">
          <Select
            aria-label={`${i + 1}. seçenek`}
            value={p.option_id}
            disabled={disabled}
            onChange={(e) =>
              set(picks.map((q, j) => (j === i ? { ...q, option_id: Number(e.target.value) } : q)))
            }
            className="w-auto"
          >
            {options
              .filter(
                (o) =>
                  o.id === p.option_id ||
                  pickable(options, picks, p.option_id).some((f) => f.id === o.id),
              )
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
          </Select>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={p.changes_photos}
              disabled={disabled}
              onChange={(e) => set(withPhotoOption(picks, i, e.target.checked))}
            />
            Fotoğrafı değiştirir
          </label>
          {!disabled && (
            <span className="ml-auto flex gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={i === 0}
                aria-label={`${i + 1}. seçeneği yukarı taşı`}
                onClick={() => move(i, -1)}
              >
                ↑
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={i === picks.length - 1}
                aria-label={`${i + 1}. seçeneği aşağı taşı`}
                onClick={() => move(i, 1)}
              >
                ↓
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`${i + 1}. seçeneği kaldır`}
                onClick={() => set(picks.filter((_, j) => j !== i))}
              >
                Kaldır
              </Button>
            </span>
          )}
        </div>
      ))}
      {!disabled && picks.length < MAX_PICKS && free.length > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            set([...picks, { option_id: free[0]?.id as number, changes_photos: false }])
          }
        >
          Seçenek ekle
        </Button>
      )}
    </div>
  );
}
