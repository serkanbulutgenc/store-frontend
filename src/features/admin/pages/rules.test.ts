import { describe, expect, it } from "vitest";
import {
  automaticSlug,
  canDelete,
  canPublish,
  canUnpublish,
  editBlockedText,
  pagePath,
  statusLabel,
  statusTone,
} from "./rules";

const page = (over = {}) => ({
  status: "published" as const,
  is_required: false,
  has_pending_change: false,
  ...over,
});

describe("statusLabel", () => {
  it("names each state in Turkish", () => {
    expect(statusLabel("draft")).toBe("Taslak");
    expect(statusLabel("pending_approval")).toBe("Onay bekliyor");
    expect(statusLabel("published")).toBe("Yayında");
    expect(statusLabel("unpublished")).toBe("Yayında değil");
  });
});

describe("statusTone", () => {
  it("marks live pages good and waiting ones for attention", () => {
    expect(statusTone("published")).toBe("good");
    expect(statusTone("pending_approval")).toBe("warn");
    expect(statusTone("draft")).toBe("neutral");
    expect(statusTone("unpublished")).toBe("neutral");
  });
});

describe("what the Owner may do with a page", () => {
  it("unpublishes a published page, never a Required one", () => {
    expect(canUnpublish(page())).toBe(true);
    expect(canUnpublish(page({ is_required: true }))).toBe(false);
    expect(canUnpublish(page({ status: "draft" }))).toBe(false);
  });

  it("deletes any page but a Required one", () => {
    expect(canDelete(page({ status: "draft" }))).toBe(true);
    expect(canDelete(page({ is_required: true }))).toBe(false);
  });

  it("publishes a draft or an unpublished page, not one that is live", () => {
    expect(canPublish(page({ status: "draft" }))).toBe(true);
    expect(canPublish(page({ status: "unpublished" }))).toBe(true);
    expect(canPublish(page())).toBe(false);
  });

  it("must decide a Pending change before editing, unpublishing or deleting", () => {
    expect(editBlockedText(page())).toBeNull();
    expect(editBlockedText(page({ has_pending_change: true }))).toMatch(/Onay bekleyenler/);
  });
});

describe("pagePath", () => {
  it("opens at the top level", () => {
    expect(pagePath("beden-rehberi")).toBe("/beden-rehberi");
  });
});

describe("automaticSlug", () => {
  it.each([
    ["Beden Rehberi", "beden-rehberi"],
    ["Mağazalarımız Şişli", "magazalarimiz-sisli"],
    ["İletişim ve Çözüm Ortağı", "iletisim-ve-cozum-ortagi"],
    ["  Gizlilik -- Politikası!  ", "gizlilik-politikasi"],
    ["snake_case title", "snake-case-title"],
  ])("%s -> %s", (title, slug) => {
    expect(automaticSlug(title)).toBe(slug);
  });

  it("falls back to sayfa when no letter or digit is left", () => {
    expect(automaticSlug("???")).toBe("sayfa");
    expect(automaticSlug("")).toBe("sayfa");
  });

  it("is never longer than an address may be", () => {
    expect(automaticSlug("a".repeat(150))).toHaveLength(100);
  });
});
