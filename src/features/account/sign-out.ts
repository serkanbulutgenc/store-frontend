import { hashKey, type QueryClient } from "@tanstack/react-query";
import { logout } from "@/features/admin/auth/allauth";
import { clearViewed } from "@/features/catalog/recently-viewed";
import { ACCOUNT_KEY } from "./queries";

/**
 * Sign out, then drop everything kept for this person so the next visitor never sees it:
 * the cached queries and the device-local Recently viewed list. A failed sign-out throws and
 * leaves both alone, because the Shopper is still signed in.
 */
export async function endSession(queryClient: QueryClient): Promise<void> {
  await logout();
  // The account answer is overwritten, not removed: whatever is watching it (the header) is
  // told at once, even when nothing else on the page changes.
  queryClient.removeQueries({
    predicate: ({ queryKey }) => hashKey(queryKey) !== hashKey(ACCOUNT_KEY),
  });
  queryClient.getMutationCache().clear();
  queryClient.setQueryData(ACCOUNT_KEY, null);
  clearViewed();
}
