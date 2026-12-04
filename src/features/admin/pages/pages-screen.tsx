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
import { can, type Me } from "@/lib/api/me";
import { formatDate } from "@/lib/format";
import { type MoveSpec, type RowMove, StatusRowMenu } from "../components/status-row-menu";
import {
  type PageRow,
  pagesAdminQuery,
  usePublishPage,
  useSubmitPage,
  useUnpublishPage,
  useWithdrawPage,
} from "./queries";
import {
  availableActions,
  canPublish,
  canUnpublish,
  pagePath,
  statusLabel,
  statusTone,
} from "./rules";

const HEADERS = ["Başlık", "Durum", "Son güncelleme", ""];

/** Every Static page: the Required ones first, then the others by title. */
export function PagesScreen({ me }: { me: Me }) {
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
                <TableCell className="space-x-2 text-right">
                  <Button size="sm" variant="outline" asChild>
                    <Link
                      to="/admin/pages/$page"
                      params={{ page: p.page }}
                      aria-label={`${p.title} düzenle`}
                    >
                      Düzenle
                    </Link>
                  </Button>
                  <PageRowMenu me={me} row={p} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

const MOVES: Record<RowMove, Omit<MoveSpec, "action">> = {
  submit: { label: "Onaya gönder", success: "Onaya gönderildi." },
  withdraw: { label: "Geri çek", success: "Geri çekildi." },
  publish: { label: "Yayınla", success: "Sayfa yayınlandı." },
  unpublish: { label: "Yayından kaldır", success: "Sayfa yayından kaldırıldı." },
};

/** The editor's status moves, on the list row. The list does not say who sent a waiting page;
 * the API refuses a withdraw by anyone else. */
function PageRowMenu({ me, row }: { me: Me; row: PageRow }) {
  const run = {
    submit: useSubmitPage(row.page),
    withdraw: useWithdrawPage(row.page),
    publish: usePublishPage(row.page),
    unpublish: useUnpublishPage(row.page),
  };
  const owner = can(me, "manage_static_pages");
  const actions: RowMove[] = availableActions(row, { owner }).map((m) => m.action);
  if (owner && canPublish(row)) actions.push("publish");
  // As in the editor: a pending change is decided before the page can be taken down.
  if (owner && canUnpublish(row) && !row.has_pending_change) actions.push("unpublish");
  return (
    <StatusRowMenu
      name={row.title}
      moves={actions.map((action) => ({ action, ...MOVES[action] }))}
      run={(action) => run[action].mutateAsync()}
    />
  );
}
