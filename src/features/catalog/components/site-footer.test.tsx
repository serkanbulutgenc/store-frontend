import { describe, expect, it } from "vitest";
import type { PublicSettings } from "@/features/basket/queries";
import { renderInStorefront } from "./render-in-storefront";
import { SiteFooter } from "./site-footer";

const seller: PublicSettings["seller"] = {
  name: "Örnek Tekstil Ltd. Şti.",
  tax_number: "1234567890",
  address: "Atatürk Cad. No: 1, Mersin",
  email: "destek@ornek.test",
  phone: "0324 123 45 67",
  return_carrier: "",
  complaint_contact: "",
};

const footer = (of: PublicSettings["seller"]) =>
  renderInStorefront(<SiteFooter items={[]} seller={of} />);

describe("Footer seller contact details", () => {
  it("shows the seller's name, address, email and phone, the last two as links", () => {
    const html = footer(seller);
    expect(html).toContain("Örnek Tekstil Ltd. Şti.");
    expect(html).toContain("Atatürk Cad. No: 1, Mersin");
    expect(html).toMatch(/<a [^>]*href="mailto:destek@ornek.test"[^>]*>destek@ornek.test<\/a>/);
    expect(html).toMatch(/<a [^>]*href="tel:03241234567"[^>]*>0324 123 45 67<\/a>/);
  });

  it("leaves an empty setting out, and the whole block when all four are empty", () => {
    const html = footer({ ...seller, address: "", phone: "" });
    expect(html).toContain("destek@ornek.test");
    expect(html).not.toContain("tel:");
    expect(html).not.toMatch(/<p[^>]*><\/p>/);
    expect(footer({ ...seller, name: "", address: "", email: "", phone: "" })).not.toContain(
      "<address",
    );
  });
});
