import { createFileRoute } from "@tanstack/react-router";
import { ContactPage } from "@/features/contact/components/contact-page";
import { contactCategoriesQuery } from "@/features/contact/queries";
import { contactHead } from "@/features/contact/seo";

export const Route = createFileRoute("/_storefront/iletisim")({
  head: ({ match }) => contactHead(match.context.siteOrigin),
  loader: ({ context }) => context.queryClient.query(contactCategoriesQuery()),
  component: ContactPage,
});
