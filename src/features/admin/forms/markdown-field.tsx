import {
  Bold,
  Heading1,
  Heading2,
  Italic,
  Link,
  List,
  ListOrdered,
  Quote,
  Table,
} from "lucide-react";
import { type FocusEventHandler, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Markdown, type PageKind } from "@/features/static-pages/markdown";
import { type Edit, insertLink, insertTable, prefixLines } from "../catalog/description-editor";
import { bold, italic, ToolButton, useTextEdits } from "./markdown-toolbar";

const line = (kind: Parameters<typeof prefixLines>[1]) => (e: Edit) => prefixLines(e, kind);

const BEFORE_HEADINGS = [
  { label: "Kalın (Ctrl+B)", Icon: Bold, change: bold },
  { label: "İtalik (Ctrl+I)", Icon: Italic, change: italic },
];

// A Static page's # is its title on screen. A Campaign page has a title already, and shows # to
// ### alike, so it gets one heading. The labels avoid "Başlık", which names the title input.
const HEADINGS: Record<PageKind, typeof BEFORE_HEADINGS> = {
  static: [
    { label: "Sayfa başlığı", Icon: Heading1, change: line("h1") },
    { label: "Bölüm başlığı", Icon: Heading2, change: line("h2") },
  ],
  campaign: [{ label: "Bölüm başlığı", Icon: Heading2, change: line("heading") }],
};

const AFTER_HEADINGS = [
  { label: "Madde listesi", Icon: List, change: line("bullet") },
  { label: "Numaralı liste", Icon: ListOrdered, change: line("number") },
  { label: "Alıntı", Icon: Quote, change: line("quote") },
  { label: "Bağlantı", Icon: Link, change: insertLink },
  { label: "Tablo", Icon: Table, change: insertTable },
];

/** The text of a Static page or Campaign page: a Markdown textarea with a formatting toolbar and
 * a Yazı / Önizleme toggle, one box that is either the text or its preview, never both. The
 * preview uses the storefront's renderer. */
export function MarkdownField({
  kind,
  id,
  name,
  value,
  onChange,
  onBlur,
  rows = 14,
  maxLength,
  invalid,
  disabled,
}: {
  kind: PageKind;
  id: string;
  name?: string;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  onBlur?: FocusEventHandler<HTMLTextAreaElement>;
  rows?: number;
  maxLength?: number;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const [preview, setPreview] = useState(false);
  const { ref, apply, onKeyDown } = useTextEdits(value, (text) =>
    onChange({ target: { value: text } }),
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        <div role="toolbar" aria-label="Biçimlendirme" className="flex flex-wrap gap-0.5">
          {[...BEFORE_HEADINGS, ...HEADINGS[kind], ...AFTER_HEADINGS].map(
            ({ label, Icon, change }) => (
              <ToolButton
                key={label}
                label={label}
                disabled={disabled || preview}
                onClick={() => apply(change)}
              >
                <Icon aria-hidden className="size-4" />
              </ToolButton>
            ),
          )}
        </div>
        <div className="ml-auto flex gap-1">
          <Button
            type="button"
            size="sm"
            variant={preview ? "outline" : "default"}
            aria-pressed={!preview}
            onClick={() => setPreview(false)}
          >
            Yazı
          </Button>
          <Button
            type="button"
            size="sm"
            variant={preview ? "default" : "outline"}
            aria-pressed={preview}
            onClick={() => setPreview(true)}
          >
            Önizleme
          </Button>
        </div>
      </div>
      {preview ? (
        <div className="min-h-24 rounded-md border p-3" data-testid="markdown-preview">
          {value.trim() ? (
            <Markdown kind={kind} source={value} />
          ) : (
            <p className="text-muted-foreground">Önizlenecek bir şey yok.</p>
          )}
        </div>
      ) : (
        <Textarea
          ref={ref}
          id={id}
          name={name}
          rows={rows}
          maxLength={maxLength}
          value={value}
          disabled={disabled}
          className="font-mono text-xs"
          aria-invalid={invalid}
          onBlur={onBlur}
          onChange={onChange}
          onKeyDown={onKeyDown}
        />
      )}
    </div>
  );
}
