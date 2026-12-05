import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ApiError } from "@/lib/api/errors";
import { useDeleteBanner } from "./queries";

type Props = { id: number; name: string; onDeleted?: () => void };

/** Delete a Banner after a confirmation. The caller decides whether to offer it (`canDelete`);
 * the API enforces the rule. */
export function DeleteBannerButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        Sil<span className="sr-only"> {props.name}</span>
      </Button>
      <DeleteBannerDialog {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The confirmation on its own, for a caller that opens it from somewhere else. */
export function DeleteBannerDialog({
  id,
  name,
  onDeleted,
  open,
  onClose,
}: Props & { open: boolean; onClose: () => void }) {
  const remove = useDeleteBanner();
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await remove(id);
      toast.success("Banner silindi.");
      onClose();
      onDeleted?.();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Beklenmeyen bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Banner'ı sil">
      <div className="space-y-3 text-sm">
        <p>
          <span className="font-medium">{name}</span> kalıcı olarak silinsin mi? Görselleri de
          silinir ve bu işlem geri alınamaz.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Vazgeç
          </Button>
          <Button size="sm" disabled={busy} onClick={() => void confirm()}>
            Sil
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
