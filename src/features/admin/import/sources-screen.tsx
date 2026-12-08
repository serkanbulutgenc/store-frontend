import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDeleteDialog } from "../components/delete-confirm";
import { sourcesQuery, useDeleteSource } from "./queries";
import type { ImportSource } from "./source-form";
import { hostOf, scheduleLabel } from "./source-form";

const SHAPE_LABEL: Record<string, string> = { nested: "İç içe", flat: "Düz" };

const RESULT: Record<string, string> = {
  done: "Tamamlandı",
  failed: "Başarısız",
  stopped: "Güvenlik freni durdurdu",
  running: "Sürüyor",
  queued: "Sırada",
};

function LastScheduled({ run }: { run: NonNullable<ImportSource["last_scheduled_run"]> }) {
  const bad = run.status === "failed" || run.status === "stopped";
  return (
    <div>
      <span className={bad ? "font-medium text-red-700" : undefined}>
        {RESULT[run.status] ?? run.status}
      </span>
      <span className="ml-2 text-xs text-muted-foreground">
        {new Date(run.created_at).toLocaleString("tr-TR")}
      </span>
    </div>
  );
}

export function SourcesScreen() {
  const { data: sources } = useSuspenseQuery(sourcesQuery);
  const remove = useDeleteSource();
  const [doomed, setDoomed] = useState<ImportSource | null>(null);
  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold">XML kaynakları</h1>
          <p className="text-muted-foreground">
            Bir tedarikçinin XML dosyasındaki alanları mağaza alanlarına bir kez eşleyip kaydedin.
          </p>
        </div>
        <Link to="/admin/import-sources/new" className={buttonVariants()}>
          Yeni kaynak
        </Link>
      </div>
      {sources.length === 0 ? (
        <p className="text-muted-foreground">Henüz XML kaynağı yok.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kaynak</TableHead>
              <TableHead>Biçim</TableHead>
              <TableHead>Ürün öğesi</TableHead>
              <TableHead>Adres</TableHead>
              <TableHead>Otomatik getirme</TableHead>
              <TableHead>Son otomatik getirme</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {sources.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <Link
                    to="/admin/import-sources/$sourceId"
                    params={{ sourceId: String(s.id) }}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {s.name}
                  </Link>
                </TableCell>
                <TableCell>{SHAPE_LABEL[s.shape] ?? s.shape}</TableCell>
                <TableCell className="font-mono text-xs">{s.item_path}</TableCell>
                <TableCell>{hostOf(s.url ?? "") || "—"}</TableCell>
                <TableCell>{scheduleLabel(s.fetch_every_minutes)}</TableCell>
                <TableCell>
                  {s.last_scheduled_run ? <LastScheduled run={s.last_scheduled_run} /> : "—"}
                </TableCell>
                <TableCell>
                  <Link
                    to="/admin/import-sources/run/$sourceId"
                    params={{ sourceId: String(s.id) }}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    İçe aktar
                  </Link>
                  <Button
                    type="button"
                    variant="outline"
                    className="ml-2"
                    aria-label={`${s.name} sil`}
                    onClick={() => setDoomed(s)}
                  >
                    Sil
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ConfirmDeleteDialog
        target={doomed && { key: doomed.id, name: doomed.name }}
        title="XML kaynağını sil"
        touches={doomed ? [`${doomed.linked_products} ürünle bağı`, "içe aktarma geçmişi"] : []}
        note="Ürünler mağazada kalır. Aynı dosya için yeni bir kaynak açarsanız ürünler yalnızca barkodla eşleşir; barkodu olmayanlar ikinci kez oluşturulur."
        run={() => remove.mutateAsync(doomed?.id as number)}
        onClose={() => setDoomed(null)}
      />
    </div>
  );
}
