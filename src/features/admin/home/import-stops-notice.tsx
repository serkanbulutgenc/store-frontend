import { Link } from "@tanstack/react-router";
import type { HomeData } from "../returns/queries";

const HEADLINES = {
  stopped: "Güvenlik freni bir XML içe aktarmayı durdurdu: hiçbir şey değiştirilmedi.",
  failed: "Bir XML içe aktarma başarısız oldu.",
  both: "Bir XML içe aktarma durdu ya da başarısız oldu: ayrıntılar aşağıda.",
};

function headline(rows: { status: string }[]) {
  const failed = rows.some((r) => r.status === "failed");
  const stopped = rows.some((r) => r.status !== "failed");
  if (failed && stopped) return HEADLINES.both;
  return failed ? HEADLINES.failed : HEADLINES.stopped;
}

/** XML sources whose latest run the safety brake stopped or that failed, with every reason. It is not a Widget:
 * it appears only while there is something to read, for whoever may import. */
export function ImportStopsNotice({ data }: { data: HomeData["import_stops"] | undefined }) {
  if (!data || data.count === 0) return null;
  return (
    <div role="alert" className="space-y-2 rounded-md border border-red-300 bg-red-50 p-3">
      <p className="font-semibold text-red-800">{headline(data.rows)}</p>
      <ul className="space-y-2">
        {data.rows.map((r) => (
          <li key={r.run_id}>
            <Link
              to="/admin/import-sources/run/$sourceId"
              params={{ sourceId: String(r.source_id) }}
              className="font-medium text-red-900 underline"
            >
              {r.source}
            </Link>
            {r.trigger === "scheduled" && (
              <span className="ml-2 text-xs text-red-800">(otomatik getirme)</span>
            )}
            <span className="ml-2 text-xs text-red-800">
              {new Date(r.stopped_at).toLocaleString("tr-TR")}
            </span>
            <ul className="list-disc pl-5 text-red-800">
              {r.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
