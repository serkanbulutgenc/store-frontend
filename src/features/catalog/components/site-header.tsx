import { Link } from "@tanstack/react-router";
import { AccountMenu } from "@/features/account/components/account-menu";
import { BasketPreview } from "@/features/basket/components/basket-preview";
import { SearchBox } from "@/features/catalog/components/search-box";
import { DesktopHeaderMenu, MobileHeaderMenu } from "@/features/menus/components/header-menu";
import type { MenuNode } from "@/features/menus/menu-link";

export function SiteHeader({ items }: { items: MenuNode[] }) {
  return (
    <header className="bg-card">
      <div className="mx-auto grid max-w-page grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-3 lg:grid-cols-[auto_minmax(0,40rem)_auto] lg:justify-between">
        <div className="flex items-center gap-1">
          <MobileHeaderMenu items={items} />
          <Link to="/" className="inline-flex items-center">
            <img
              src="/auraa-logo.svg"
              alt="Auraa Giyim"
              width={220}
              height={134}
              className="h-16 w-auto lg:h-20"
            />
          </Link>
        </div>
        <div className="order-last col-span-3 lg:order-none lg:col-span-1">
          <SearchBox />
        </div>
        <div className="col-start-3 row-start-1 flex items-center lg:col-start-auto lg:row-start-auto">
          <AccountMenu />
          <BasketPreview />
        </div>
      </div>
      <DesktopHeaderMenu items={items} />
    </header>
  );
}
