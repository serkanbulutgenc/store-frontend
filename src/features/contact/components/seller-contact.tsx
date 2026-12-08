import type { PublicSettings } from "@/features/basket/queries";
import { cn } from "@/lib/utils";

const linkClass = "hover:text-foreground hover:underline";

/** Who sells here and how to reach them, from Store settings. An empty setting is left out. */
export function SellerContact({
  seller,
  className,
}: {
  seller: PublicSettings["seller"];
  className?: string;
}) {
  const { name, address, email, phone } = seller;
  if (!(name || address || email || phone)) return null;
  return (
    <address className={cn("space-y-1 not-italic text-muted-foreground", className)}>
      {name && <p className="font-medium text-foreground">{name}</p>}
      {address && <p className="whitespace-pre-line">{address}</p>}
      {email && (
        <p>
          <a href={`mailto:${email}`} className={linkClass}>
            {email}
          </a>
        </p>
      )}
      {phone && (
        <p>
          <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className={linkClass}>
            {phone}
          </a>
        </p>
      )}
    </address>
  );
}
