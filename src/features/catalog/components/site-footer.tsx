import type { PublicSettings } from "@/features/basket/queries";
import { SellerContact } from "@/features/contact/components/seller-contact";
import { FooterMenu } from "@/features/menus/components/footer-menu";
import type { MenuNode } from "@/features/menus/menu-link";

export function SiteFooter({
  items,
  seller,
}: {
  items: MenuNode[];
  seller?: PublicSettings["seller"];
}) {
  return (
    <footer className="mt-16 border-t border-border bg-muted">
      <div className="mx-auto max-w-page px-4 py-6">
        <nav aria-label="Yasal bilgiler">
          <FooterMenu items={items} />
        </nav>
        {seller && <SellerContact seller={seller} className="mt-6" />}
        <div className="mt-4 flex items-center gap-3 text-muted-foreground">
          <img src="/auraa-logo.svg" alt="" width={79} height={48} className="h-12 w-auto" />
          <p>© Auraa Giyim</p>
        </div>
      </div>
    </footer>
  );
}
