import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export type Parcel = { number: string; tracking_number: string };

type Props = {
  numbers: string[];
  /** The shop's carriers; the API refuses any other name. */
  carriers: string[];
  /** Reports the outcome itself; a throw is shown in the form and keeps it open. */
  ship: (carrier: string, parcels: Parcel[]) => Promise<unknown>;
  onClose: () => void;
};

/** Ship preparing orders: one carrier, one tracking number per order. */
export function BulkShipDialog({ open, ...props }: Props & { open: boolean }) {
  const count = props.numbers.length;
  return (
    <Dialog
      open={open}
      onClose={props.onClose}
      title={count > 1 ? `${count} siparişi kargola` : "Kargola"}
    >
      {open && <Form {...props} />}
    </Dialog>
  );
}

function Form({ numbers, carriers, ship, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [picked, setCarrier] = useState("");
  // The carriers may still be loading when the form opens.
  const carrier = picked || (carriers[0] ?? "");
  const [tracking, setTracking] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!carrier.trim() || numbers.some((n) => !tracking[n]?.trim())) {
      setError("Kargo firmasını ve her siparişin takip numarasını girin.");
      return;
    }
    setBusy(true);
    try {
      await ship(
        carrier,
        numbers.map((number) => ({ number, tracking_number: (tracking[number] ?? "").trim() })),
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "İşlem yapılamadı.");
      setBusy(false);
    }
  }

  return (
    <form className="space-y-3" onSubmit={submit}>
      <div className="space-y-1">
        <label htmlFor="bulk-carrier" className="block font-medium">
          Kargo firması
        </label>
        <Select
          id="bulk-carrier"
          autoFocus
          value={carrier}
          onChange={(e) => setCarrier(e.target.value)}
        >
          {carriers.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </div>
      {numbers.map((n) => (
        <div key={n} className="space-y-1">
          <label htmlFor={`track-${n}`} className="block font-mono text-xs">
            {n} · takip numarası
          </label>
          <Input
            id={`track-${n}`}
            value={tracking[n] ?? ""}
            onChange={(e) => setTracking((t) => ({ ...t, [n]: e.target.value }))}
          />
        </div>
      ))}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onClose}>
          Vazgeç
        </Button>
        <Button type="submit" size="sm" disabled={busy}>
          Kargola
        </Button>
      </div>
    </form>
  );
}
