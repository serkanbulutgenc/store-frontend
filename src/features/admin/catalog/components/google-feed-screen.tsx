import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { flagLabel, reasonLabel } from "../google-feed";
import { googleFeedQuery } from "../queries";

export function GoogleFeedScreen() {
  const { data } = useSuspenseQuery(googleFeedQuery);
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(data.feed_url);
    setCopied(true);
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Google Merchant Center</h1>
        <p className="text-muted-foreground">
          Merchant Center'a ürün akışı olarak bu adresi verin. Google akışı kendi takvimine göre
          okur; her varyant ayrı bir kayıt olur.
        </p>
      </div>
      <div className="flex max-w-xl items-end gap-2">
        <div className="flex-1 space-y-1">
          <label htmlFor="feed-url" className="block font-medium">
            Akış adresi
          </label>
          <Input
            id="feed-url"
            readOnly
            value={data.feed_url}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
        <Button type="button" variant="outline" onClick={copy}>
          {copied ? "Kopyalandı" : "Kopyala"}
        </Button>
      </div>
      {data.products.length === 0 ? (
        <p className="text-muted-foreground">Yayındaki tüm ürünler Google akışında.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ürün</TableHead>
              <TableHead>Durum</TableHead>
              <TableHead>Nedenler ve uyarılar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.products.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <Link
                    to="/admin/products/$productId"
                    params={{ productId: String(p.id) }}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {p.title}
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge tone={p.left_out ? "warn" : "neutral"}>
                    {p.left_out ? "Akışta değil" : "Akışta, uyarı var"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <ul className="space-y-0.5">
                    {p.reasons.map((code) => (
                      <li key={code}>{reasonLabel(code)}</li>
                    ))}
                    {p.flags.map((flag) => (
                      <li key={flag.code} className="text-muted-foreground">
                        {flagLabel(flag)}
                      </li>
                    ))}
                  </ul>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
