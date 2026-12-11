/** The Release the store runs. The API names it to the Owner only, so Staff get none. */
export function ReleaseLine({ release }: { release?: string | null }) {
  if (!release) return null;
  return (
    <p className="truncate px-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
      Sürüm {release}
    </p>
  );
}
