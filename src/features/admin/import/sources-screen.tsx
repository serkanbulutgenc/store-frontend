import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { sourcesQuery } from "./queries";
import { hostOf } from "./source-form";

const SHAPE_LABEL: Record<string, string> = { nested: "İç içe", flat: "Düz" };

export function SourcesScreen() {
  const { data: sources } = useSuspenseQuery(sourcesQuery);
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
                <TableCell>
                  <Link
                    to="/admin/import-sources/run/$sourceId"
                    params={{ sourceId: String(s.id) }}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    İçe aktar
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
