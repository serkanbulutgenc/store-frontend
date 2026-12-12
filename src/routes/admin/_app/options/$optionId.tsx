import { createFileRoute } from "@tanstack/react-router";
import { NotFoundState } from "@/components/route-states";
import { optionsQuery } from "@/features/admin/catalog/queries";
import { requirePermission } from "@/features/admin/guard";
import { OptionValuesScreen } from "@/features/admin/options/option-values-screen";

export const Route = createFileRoute("/admin/_app/options/$optionId")({
  notFoundComponent: () => <NotFoundState home="/admin" />,
  beforeLoad: ({ context }) => requirePermission(context.me, "manage_options"),
  loader: ({ context }) => context.queryClient.query(optionsQuery),
  component: function Page() {
    const { me } = Route.useRouteContext();
    const { optionId } = Route.useParams();
    return <OptionValuesScreen me={me} optionId={Number(optionId)} />;
  },
});
