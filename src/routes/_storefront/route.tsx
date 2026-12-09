import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AnnouncementBar } from "@/features/banners/components/announcement-bar";
import { bannersQuery } from "@/features/banners/queries";
import { settingsQuery } from "@/features/basket/queries";
import { SiteFooter } from "@/features/catalog/components/site-footer";
import { SiteHeader } from "@/features/catalog/components/site-header";
import { PendingFavorite } from "@/features/favorites/components/heart-button";
import { menusQuery } from "@/features/menus/queries";
import { requiredPagePath } from "@/features/static-pages/links";
import { staticPagesQuery } from "@/features/static-pages/queries";

export const Route = createFileRoute("/_storefront")({
  loader: async ({ context }) => {
    const [menus, banners, settings, pages] = await Promise.all([
      context.queryClient.query(menusQuery),
      // Banners and Store settings are optional: a failure must not take the storefront down.
      context.queryClient.query(bannersQuery()).catch(() => null),
      context.queryClient.query(settingsQuery).catch(() => null),
      context.queryClient.query(staticPagesQuery).catch(() => null),
    ]);
    return {
      ...menus,
      announcement: banners?.announcement ?? [],
      seller: settings?.seller,
      // For the page heads' structured data: the Owner may move the returns page.
      returnsPath: requiredPagePath(pages ?? undefined, "returns_withdrawal"),
    };
  },
  component: function StorefrontLayout() {
    const menus = Route.useLoaderData();
    return (
      <div data-theme="storefront" className="min-h-screen bg-background text-foreground">
        <AnnouncementBar messages={menus.announcement} />
        <SiteHeader items={menus.header} />
        <PendingFavorite />
        <Outlet />
        <SiteFooter items={menus.footer} seller={menus.seller} />
      </div>
    );
  },
});
