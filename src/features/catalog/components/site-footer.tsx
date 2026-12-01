import { FooterMenu } from "@/features/menus/components/footer-menu";
import type { MenuNode } from "@/features/menus/menu-link";

export function SiteFooter({ items }: { items: MenuNode[] }) {
  return (
    <footer className="mt-16 border-t border-border bg-muted">
      <nav aria-label="Yasal bilgiler" className="mx-auto max-w-page px-4 py-6">
        <FooterMenu items={items} />
        <div className="mt-4 flex items-center gap-3 text-muted-foreground">
          <img src="/auraa-logo.svg" alt="" width={79} height={48} className="h-12 w-auto" />
          <p>© Auraa Giyim</p>
        </div>
      </nav>
    </footer>
  );
}
