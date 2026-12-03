import { useState } from "react";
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
import { Markdown, type PageKind } from "@/features/static-pages/markdown";
import { formatDate } from "@/lib/format";
import {
  type ApprovalItem,
  type FieldDiff,
  fieldLabel,
  formatValue,
  itemKey,
  kindBadge,
} from "./rules";

const HEADERS = ["Tür", "Başlık", "Gönderen", "Tarih", ""];

/** What waits, oldest first. Staff's submitter name is shown so the Owner knows whom to ask. */
export function QueueTable({
  items,
  onReview,
}: {
  items: ApprovalItem[];
  onReview: (item: ApprovalItem) => void;
}) {
  return (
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
          {items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={HEADERS.length} className="text-center text-muted-foreground">
                Onay bekleyen bir şey yok.
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => {
              const badge = kindBadge(item);
              return (
                <TableRow key={itemKey(item)}>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <span>{item.label}</span>
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                    </div>
                  </TableCell>
                  <TableCell className="font-medium">{item.title}</TableCell>
                  <TableCell>{item.submitted_by?.name ?? "—"}</TableCell>
                  <TableCell>{item.submitted_at ? formatDate(item.submitted_at) : "—"}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`${item.title} incele`}
                      onClick={() => onReview(item)}
                    >
                      İncele
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}

// The approval types with page text, the field that holds it and how it is rendered.
const PAGE_TEXT: Record<string, { field: string; kind: PageKind }> = {
  static_page: { field: "body", kind: "static" },
  campaign_page: { field: "description", kind: "campaign" },
};

const changedBadge = (
  <Badge tone="warn" className="ml-1.5">
    Değişti
  </Badge>
);

/** One version of a page's text, as the Storefront will show it. */
function TextPreview({
  label,
  kind,
  value,
  changed,
}: {
  label: string;
  kind: PageKind;
  value: unknown;
  changed: boolean;
}) {
  return (
    <div className="space-y-1">
      <p className="font-medium">
        {label}
        {changed && changedBadge}
      </p>
      <section
        aria-label={label}
        className={`rounded-md border border-border p-3 ${changed ? "bg-amber-50" : ""}`}
      >
        {typeof value === "string" && value.trim() ? (
          <Markdown kind={kind} source={value} />
        ) : (
          <p className="text-muted-foreground">—</p>
        )}
      </section>
    </div>
  );
}

/** The live and the waiting text side by side; a field that differs is marked. For a first draft
 * the live column is empty and every field counts as new. Page text can also be previewed: it
 * then leaves the table for two full-width boxes, since a column is too narrow for a page. */
export function DiffTable({
  type,
  fields,
  isChange,
}: {
  type: string;
  fields: FieldDiff[];
  isChange: boolean;
}) {
  const [preview, setPreview] = useState(false);
  const page = PAGE_TEXT[type];
  const text = fields.find((f) => f.field === page?.field);
  const rows = preview ? fields.filter((f) => f !== text) : fields;
  const table = (
    <div className="overflow-x-auto rounded-md border border-border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Alan</TableHead>
            <TableHead>{isChange ? "Yayındaki" : "Şu an"}</TableHead>
            <TableHead>Bekleyen</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((f) => (
            <TableRow
              key={f.field}
              data-changed={f.changed}
              className={f.changed ? "bg-amber-50" : ""}
            >
              <TableCell className="font-medium">
                {fieldLabel(f.field)}
                {f.changed && changedBadge}
              </TableCell>
              <TableCell className="whitespace-pre-wrap text-muted-foreground">
                {isChange ? formatValue(f.live) : "—"}
              </TableCell>
              <TableCell className="whitespace-pre-wrap">{formatValue(f.pending)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
  if (!page || !text) return table;
  return (
    <div className="space-y-3">
      <div className="flex justify-end gap-1">
        {[false, true].map((mode) => (
          <Button
            key={String(mode)}
            type="button"
            size="sm"
            variant={preview === mode ? "default" : "outline"}
            aria-pressed={preview === mode}
            onClick={() => setPreview(mode)}
          >
            {mode ? "Önizleme" : "Metin"}
          </Button>
        ))}
      </div>
      {rows.length > 0 && table}
      {preview && (
        <>
          {isChange && (
            <TextPreview
              label="Yayındaki"
              kind={page.kind}
              value={text.live}
              changed={text.changed}
            />
          )}
          <TextPreview
            label="Bekleyen"
            kind={page.kind}
            value={text.pending}
            changed={text.changed}
          />
        </>
      )}
    </div>
  );
}
