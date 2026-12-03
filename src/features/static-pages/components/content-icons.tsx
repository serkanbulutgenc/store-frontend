import { ArrowRight, Mail, MapPin, Phone, ShoppingBag } from "lucide-react";
import type { ComponentType, SVGProps } from "react";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

// lucide has no brand logos, so these three are drawn here in its line style.
function BrandIcon({ path, ...props }: SVGProps<SVGSVGElement> & { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d={path} />
    </svg>
  );
}

const InstagramIcon: Icon = (props) => (
  <BrandIcon
    {...props}
    path="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M17.5 6.5h.01"
  />
);
const WhatsAppIcon: Icon = (props) => (
  <BrandIcon
    {...props}
    path="M3 21l1.7-5A9 9 0 1 1 8 19.3z M9 8.5c-.5 3 3.5 7 6.5 6.5l.5-1.5-2-1-1 1c-1.2-.5-2-1.3-2.500-2.500l1-1-1-2z"
  />
);
const FacebookIcon: Icon = (props) => (
  <BrandIcon {...props} path="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
);

/** The icons a button may name, with what "Blok ekle" calls them. Stored page versions use the
 * names, so a name cannot later be dropped or changed. */
export const CONTENT_ICONS = {
  "arrow-right": { label: "Ok", Icon: ArrowRight },
  "shopping-bag": { label: "Alışveriş çantası", Icon: ShoppingBag },
  phone: { label: "Telefon", Icon: Phone },
  mail: { label: "E-posta", Icon: Mail },
  "map-pin": { label: "Konum", Icon: MapPin },
  instagram: {
    label: "Instagram",
    Icon: InstagramIcon,
  },
  whatsapp: {
    label: "WhatsApp",
    Icon: WhatsAppIcon,
  },
  facebook: {
    label: "Facebook",
    Icon: FacebookIcon,
  },
} satisfies Record<string, { label: string; Icon: Icon }>;

export type ContentIcon = keyof typeof CONTENT_ICONS;
