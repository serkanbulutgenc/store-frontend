import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { type RequiredPageKey, requiredPagePath } from "../links";
import { staticPagesQuery } from "../queries";

/** A link to a Required page's current URL. Without one, only its text. */
export function RequiredPageLink({
  page,
  target,
  children,
}: {
  page: RequiredPageKey;
  target?: "_blank";
  children: ReactNode;
}) {
  const { data: pages } = useQuery(staticPagesQuery);
  const path = requiredPagePath(pages, page);
  if (!path) return <>{children}</>;
  return (
    <Link to={path} target={target} className="text-primary underline">
      {children}
    </Link>
  );
}
