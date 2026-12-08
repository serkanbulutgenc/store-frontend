import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ChevronRight,
  FileText,
  ListChecks,
  MessageSquare,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HeartButton } from "@/features/favorites/components/heart-button";
import { ReviewsSection } from "@/features/reviews/components/reviews-section";
import { StarsInline } from "@/features/reviews/components/stars";
import { formatAverage } from "@/features/reviews/format";
import { reviewsQuery } from "@/features/reviews/queries";
import { NotifyHint, NotifyMe } from "@/features/stock-alerts/components/notify-me";
import { cn } from "@/lib/utils";
import { addLabel } from "../product-options";
import type { ProductSearch } from "../product-search";
import type { ProductCard, ProductDetail } from "../queries";
import { recordViewed } from "../recently-viewed";
import { BrandLogo } from "./brand-logo";
import { Price } from "./product-card";
import { ProductDescription } from "./product-description";
import { ProductGallery } from "./product-gallery";
import { RecentlyViewed } from "./recently-viewed";
import { SimilarProducts } from "./similar-products";
import { SizePickerExtras } from "./size-guide";
import { ColourChips, HygieneNotice, QuantityStepper, SizeChips } from "./variant-picker/options";
import { useVariantPick } from "./variant-picker/use-variant-pick";

const tabClass =
  "h-auto gap-2 py-3 text-base group-data-[orientation=horizontal]/tabs:after:bottom-[-1px]";

function ProductTabs({
  product,
  tab,
  onTabChange,
}: {
  product: ProductDetail;
  tab: string;
  onTabChange: (tab: string) => void;
}) {
  const { data: reviews } = useQuery(reviewsQuery(product.slug, 1));
  return (
    <Tabs id="yorumlar" value={tab} onValueChange={onTabChange} className="mt-12 scroll-mt-6">
      {/* Two columns on a phone, one full-width row from `md` up. */}
      <TabsList
        variant="line"
        className="grid w-full grid-cols-2 border-b border-border p-0 group-data-[orientation=horizontal]/tabs:h-auto md:flex"
      >
        <TabsTrigger value="attributes" className={tabClass}>
          <ListChecks className="size-5" aria-hidden="true" />
          Ürün özellikleri
        </TabsTrigger>
        <TabsTrigger value="description" className={tabClass}>
          <FileText className="size-5" aria-hidden="true" />
          Açıklama
        </TabsTrigger>
        <TabsTrigger value="reviews" className={cn(tabClass, "col-span-2")}>
          <MessageSquare className="size-5" aria-hidden="true" />
          Yorumlar{reviews ? ` (${reviews.count})` : ""}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="attributes" className="pt-4">
        {product.attributes.length > 0 ? (
          <dl className="grid max-w-3xl grid-cols-[auto_1fr] gap-x-6 gap-y-1">
            {product.attributes.map((a) => (
              <div key={a.name} className="contents">
                <dt className="text-muted-foreground">{a.name}</dt>
                <dd>{a.values.join(", ")}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-muted-foreground">Ürün özelliği yok.</p>
        )}
      </TabsContent>
      {/* Stays mounted so search engines get the whole Description in the server's HTML. */}
      <TabsContent value="description" forceMount className="pt-4 data-[state=inactive]:hidden">
        {product.description ? (
          <ProductDescription source={product.description} />
        ) : (
          <p className="text-muted-foreground">Açıklama yok.</p>
        )}
      </TabsContent>
      {/* Stays mounted so a half-written review and the page number survive a tab switch. */}
      <TabsContent value="reviews" forceMount className="pt-4 data-[state=inactive]:hidden">
        <ReviewsSection key={product.slug} slug={product.slug} productId={product.id} />
      </TabsContent>
    </Tabs>
  );
}

export function ProductPage({
  product,
  similar,
  initial,
}: {
  product: ProductDetail;
  similar: ProductCard[];
  /** The colour and size a Variant link named, if any. */
  initial?: ProductSearch;
}) {
  const pick = useVariantPick(product, initial);
  useEffect(() => recordViewed(product.slug), [product.slug]);
  const { colourId, sizes, size: activeSize, variant, needsSize, colourSoldOut } = pick;
  // The picked tab belongs to one Product: moving to another starts at the first tab.
  const [picked, setPicked] = useState({ slug: product.slug, tab: "attributes" });
  const tab = picked.slug === product.slug ? picked.tab : "attributes";
  const setTab = (next: string) => setPicked({ slug: product.slug, tab: next });

  function showReviews() {
    setTab("reviews");
    // Scroll once the reviews are on screen, so the page is already tall enough.
    requestAnimationFrame(() =>
      document.getElementById("yorumlar")?.scrollIntoView({ behavior: "smooth" }),
    );
  }

  return (
    <main className="mx-auto max-w-page px-4 py-6">
      {product.breadcrumbs.length > 0 && (
        <nav aria-label="Konum" className="mb-4 text-muted-foreground">
          <ol className="flex flex-wrap gap-1">
            <li>
              <Link to="/" className="hover:underline">
                Ana sayfa
              </Link>
            </li>
            {product.breadcrumbs.map((c) => (
              <li key={c.slug} className="flex gap-1">
                <ChevronRight className="size-4 self-center" aria-hidden="true" />
                <Link to="/kategori/$slug" params={{ slug: c.slug }} className="hover:underline">
                  {c.name}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="gap-10 lg:grid lg:grid-cols-2">
        <ProductGallery
          key={colourId}
          photos={pick.photos}
          fallback={product.image}
          sizes="(min-width: 1024px) 50vw, 100vw"
        />
        <div className="mt-6 space-y-5 lg:mt-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              {product.brand && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <BrandLogo url={product.brand.logo_url} />
                  {product.brand.name}
                </p>
              )}
              <h1 className="text-2xl font-semibold">{product.title}</h1>
              <button
                type="button"
                onClick={showReviews}
                className="mt-1 inline-flex items-center gap-2 text-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              >
                {product.rating_average !== null && product.rating_count > 0 ? (
                  <>
                    <StarsInline stars={Math.round(product.rating_average)} />
                    <span className="font-medium">{formatAverage(product.rating_average)}</span>
                    <span className="text-muted-foreground">
                      · {product.rating_count} değerlendirme
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Henüz değerlendirme yok</span>
                )}
              </button>
            </div>
          </div>
          <div className="text-xl">
            {variant && variant.price !== product.price ? (
              // A Variant with its own price: the Product's old price would not describe it.
              <Price
                price={variant.price}
                oldPrice={null}
                shelfPrice={variant.shelf_price}
                campaignPercentage={product.campaign_percentage}
              />
            ) : (
              <Price
                price={product.price}
                oldPrice={product.old_price}
                shelfPrice={product.shelf_price}
                campaignPercentage={product.campaign_percentage}
              />
            )}
            <p className="text-sm text-muted-foreground">KDV dahil</p>
          </div>
          {product.sold_out && (
            <p className="rounded-md bg-muted px-3 py-2 font-medium" role="status">
              Tükendi
            </p>
          )}

          <ColourChips colours={product.colours} colourId={colourId} onSelect={pick.setColourId} />
          <SizeChips sizes={sizes} size={activeSize} onSelect={pick.setSize} />
          <SizePickerExtras product={product} />

          <div className="space-y-2">
            <p aria-live="polite" className="min-h-6 font-medium text-primary">
              {pick.label}
            </p>
            <div className="flex items-stretch gap-2">
              <QuantityStepper quantity={pick.quantity} onChange={pick.setQuantity} />
              <Button
                size="lg"
                className="h-12 min-w-0 flex-1"
                disabled={!pick.canAdd || pick.pending}
                onClick={() => variant && pick.addVariant(variant.id)}
              >
                <ShoppingBag className="size-5" aria-hidden="true" />
                {addLabel(variant, needsSize, colourSoldOut)}
              </Button>
              <HeartButton
                productId={product.id}
                className="size-12 shrink-0 border border-border bg-card shadow-none hover:bg-accent"
              />
            </div>
            {variant && !variant.in_stock && (
              <NotifyMe productSlug={product.slug} variantId={variant.id} />
            )}
            {colourSoldOut && !variant && <NotifyHint />}
          </div>

          <p className="flex items-start gap-2 rounded-md bg-rose-soft px-3 py-2 text-sm">
            <Truck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Kapıda ödeme veya havale ile ödeyebilirsiniz. Kargo ücreti sepette gösterilir.
          </p>
          {product.is_hygiene && <HygieneNotice />}
        </div>
      </div>
      <ProductTabs product={product} tab={tab} onTabChange={setTab} />
      <div className="mt-12 empty:hidden">
        <SimilarProducts products={similar} />
      </div>
      <div className="mt-12 empty:hidden">
        <RecentlyViewed currentSlug={product.slug} />
      </div>
    </main>
  );
}
