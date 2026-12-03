import {
  Bold,
  Heading1,
  Heading2,
  ImagePlus,
  Italic,
  Link,
  List,
  ListOrdered,
  Quote,
  Table,
} from "lucide-react";
import { type FocusEventHandler, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { blockProblems, hasContentBlock } from "@/features/static-pages/blocks";
import { CONTENT_ICONS, type ContentIcon } from "@/features/static-pages/components/content-icons";
import { Markdown, type PageKind } from "@/features/static-pages/markdown";
import {
  type Edit,
  imagesMissingAlt,
  insertButton,
  insertCallout,
  insertCollapsible,
  insertIconButton,
  insertImage,
  insertLink,
  insertTable,
  insertTabs,
  type LineKind,
  prefixLines,
} from "../catalog/description-editor";
import { uploadDescriptionImage } from "../catalog/description-image";
import { bold, italic, ToolButton, useTextEdits } from "./markdown-toolbar";

const line = (kind: LineKind) => (e: Edit) => prefixLines(e, kind);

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
  campaign: [{ label: "Bölüm başlığı", Icon: Heading2, change: line("h3") }],
};

const AFTER_HEADINGS = [
  { label: "Madde listesi", Icon: List, change: line("bullet") },
  { label: "Numaralı liste", Icon: ListOrdered, change: line("number") },
  { label: "Alıntı", Icon: Quote, change: line("quote") },
  { label: "Bağlantı", Icon: Link, change: insertLink },
  { label: "Tablo", Icon: Table, change: insertTable },
];

const BLOCKS = [
  { label: "Sekmeler", change: insertTabs },
  { label: "Açılır bölüm", change: insertCollapsible },
  { label: "Bilgi kutusu", change: (e: Edit) => insertCallout(e, "info") },
  { label: "Uyarı kutusu", change: (e: Edit) => insertCallout(e, "warning") },
];

const ICONS = Object.entries(CONTENT_ICONS) as [ContentIcon, { label: string }][];

// Buttons pick their icon from a submenu, so nobody has to know an icon's name.
const BUTTON_BLOCKS = [
  ...(["primary", "outline"] as const).map((style) => ({
    label: style === "primary" ? "Düğme" : "Çerçeveli düğme",
    choices: [
      { label: "Simgesiz", change: (e: Edit) => insertButton(e, style) },
      ...ICONS.map(([icon, { label }]) => ({
        label,
        change: (e: Edit) => insertButton(e, style, icon),
      })),
    ],
  })),
  {
    label: "Simge düğmesi",
    choices: ICONS.map(([icon, { label }]) => ({
      label,
      change: (e: Edit) => insertIconButton(e, icon, label),
    })),
  },
];

const REQUIRED_WARNING = "Zorunlu sayfada blok kullanılamaz; bu haliyle kaydedilemez.";

/** The text of a Static page or Campaign page: a Markdown textarea with a formatting toolbar and
 * a Yazı / Önizleme toggle, one box that is either the text or its preview, never both. The
 * preview uses the storefront's renderer. "Blok ekle" adds a Content block; a Required page has
 * none (`noBlocks`), but takes images like any other. Broken blocks and images without alt text
 * are warned about, and saving stays allowed. Everyone who may edit a page may upload. */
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
  noBlocks,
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
  noBlocks?: boolean;
}) {
  const [preview, setPreview] = useState(false);
  const { ref, apply, onKeyDown } = useTextEdits(value, (text) =>
    onChange({ target: { value: text } }),
  );
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const missingAlt = imagesMissingAlt(value);
  const warnings = [
    ...(noBlocks && hasContentBlock(value) ? [REQUIRED_WARNING] : blockProblems(value)),
    ...(missingAlt > 0 ? [`${missingAlt} görselin açıklaması (alt metni) eksik.`] : []),
  ];

  async function upload(file: File) {
    setUploading(true);
    try {
      const url = await uploadDescriptionImage(file);
      apply((edit) => insertImage(edit, url));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Görsel yüklenemedi.");
    } finally {
      setUploading(false);
    }
  }
  // The menu hands focus back to its button as it closes, which would take it from the text.
  const refocusText = useRef(false);
  const renderItem = ({ label, change }: { label: string; change: (e: Edit) => Edit }) => (
    <DropdownMenuItem
      key={label}
      onSelect={() => {
        refocusText.current = true;
        apply(change);
      }}
    >
      {label}
    </DropdownMenuItem>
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
          <ToolButton
            label="Metne görsel ekle"
            disabled={disabled || preview || uploading}
            onClick={() => picker.current?.click()}
          >
            <ImagePlus aria-hidden className="size-4" />
          </ToolButton>
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-label="Görsel dosyası seç"
            disabled={disabled || preview || uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void upload(file);
            }}
          />
        </div>
        {!noBlocks && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" variant="outline" disabled={disabled || preview}>
                Blok ekle
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              // Drawn on <body>, so it needs the Dashboard's colours of its own.
              data-theme="admin"
              align="start"
              onCloseAutoFocus={(e) => {
                if (!refocusText.current) return;
                refocusText.current = false;
                e.preventDefault();
                ref.current?.focus();
              }}
            >
              {BLOCKS.map(renderItem)}
              {BUTTON_BLOCKS.map(({ label, choices }) => (
                <DropdownMenuSub key={label}>
                  <DropdownMenuSubTrigger>{label}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>{choices.map(renderItem)}</DropdownMenuSubContent>
                </DropdownMenuSub>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <div className="ml-auto flex gap-1">
          <Button
            type="button"
            size="sm"
            variant={preview ? "outline" : "default"}
            aria-pressed={!preview}
            disabled={uploading}
            onClick={() => setPreview(false)}
          >
            Yazı
          </Button>
          <Button
            type="button"
            size="sm"
            variant={preview ? "default" : "outline"}
            aria-pressed={preview}
            disabled={uploading}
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
      {warnings.length > 0 && (
        <ul role="status" className="text-sm text-amber-700">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
