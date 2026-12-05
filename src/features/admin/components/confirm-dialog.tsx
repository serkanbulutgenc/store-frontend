import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

export type Confirmation = {
  title: string;
  message: ReactNode;
  /** Holds back "Onayla" while the message is still being worked out. */
  waiting?: boolean;
  /** Does the work and reports success itself; a throw is shown here and keeps it open. */
  run: () => Promise<unknown>;
};

/** "Are you sure?" for a one-click change. `null` means closed. */
export function ConfirmDialog({
  confirmation,
  onClose,
}: {
  confirmation: Confirmation | null;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await confirmation?.run();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "İşlem yapılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={confirmation !== null} onClose={onClose} title={confirmation?.title ?? ""}>
      <p>{confirmation?.message}</p>
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={onClose}>
          Vazgeç
        </Button>
        <Button size="sm" disabled={busy || confirmation?.waiting} onClick={confirm}>
          Onayla
        </Button>
      </div>
    </Dialog>
  );
}
