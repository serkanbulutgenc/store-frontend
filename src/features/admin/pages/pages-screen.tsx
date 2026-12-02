import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { pagesAdminQuery } from "./queries";
import { pagePath, statusLabel, statusTone } from "./rules";

const HEADERS = ["Başlık", "Durum", "Son güncelleme", ""];

/** Every Static page: the Required ones first, then the others by title. */
export function PagesScreen() {
  const { data: pages } = useSuspenseQuery(pagesAdminQuery);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Sayfalar</h1>
        <Button size="sm" asChild>
          <Link to="/admin/pages/new">Yeni sayfa</Link>
        </Button>
      </div>
      <p className="text-muted-foreground">
        Mağazada sayfa adresinin kendisinde açılır, örneğin /beden-rehberi. “Zorunlu” sayfalar
        siparişteki yasal metinlerdir: her zaman yayındadır, silinemez ve yayından kaldırılamaz.
      </p>
      <div className="overflow-x-auto rounded-md border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {HEADERS.map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pages.map((p) => (
              <TableRow key={p.page}>
                <TableCell>
                  <Link
                    to="/admin/pages/$page"
                    params={{ page: p.page }}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {p.title}
                  </Link>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {pagePath(p.slug)}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={statusTone(p.status)}>{statusLabel(p.status)}</Badge>
                    {p.has_pending_change && <Badge tone="warn">Bekleyen değişiklik</Badge>}
                    {p.is_required && <Badge>Zorunlu</Badge>}
                  </div>
                </TableCell>
                <TableCell>{formatDate(p.updated_at)}</TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="outline" asChild>
                    <Link
                      to="/admin/pages/$page"
                      params={{ page: p.page }}
                      aria-label={`${p.title} düzenle`}
                    >
                      Düzenle
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
