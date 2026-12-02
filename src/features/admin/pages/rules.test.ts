import { describe, expect, it } from "vitest";
import {
  automaticSlug,
  availableActions,
  canDelete,
  canPublish,
  canUnpublish,
  editBlockedText,
  editNote,
  editTarget,
  pagePath,
  slugEditable,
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

describe("availableActions", () => {
  const labels = (over: object, owner: boolean) =>
    availableActions(page(over), { owner }).map((a) => a.action);

  it("lets Staff submit a draft and withdraw a waiting page, never publish", () => {
    expect(labels({ status: "draft" }, false)).toEqual(["submit"]);
    expect(labels({ status: "pending_approval" }, false)).toEqual(["withdraw"]);
    expect(labels({ status: "published" }, false)).toEqual([]);
    expect(labels({ status: "unpublished" }, false)).toEqual([]);
  });
});

describe("editTarget", () => {
  const target = (over: object, owner: boolean) => editTarget(page(over), { owner });

  it("sends a Staff edit to the page when a draft, to a pending change when live, nowhere else", () => {
    expect(target({ status: "draft" }, false)).toBe("page");
    expect(target({ status: "published" }, false)).toBe("pending-change");
    expect(target({ status: "pending_approval" }, false)).toBe("none");
    expect(target({ status: "unpublished" }, false)).toBe("none");
  });

  it("keeps a Required page read-only for Staff in every state", () => {
    for (const status of ["draft", "pending_approval", "published", "unpublished"] as const)
      expect(target({ status, is_required: true }, false)).toBe("none");
  });
});

describe("editTarget for the Owner", () => {
  it("edits the page, except a live one with a Staff change waiting", () => {
    expect(editTarget(page({ status: "draft" }), { owner: true })).toBe("page");
    expect(editTarget(page(), { owner: true })).toBe("page");
    expect(editTarget(page({ has_pending_change: true }), { owner: true })).toBe("none");
  });
});

describe("slugEditable", () => {
  it("lets the Owner change the address any time", () => {
    expect(slugEditable(page({ is_required: true }), { owner: true }, 3)).toBe(true);
  });

  it("lets Staff set it only on a page never published, and never a Required one", () => {
    expect(slugEditable(page({ status: "draft" }), { owner: false }, 0)).toBe(true);
    expect(slugEditable(page({ status: "unpublished" }), { owner: false }, 1)).toBe(false);
    expect(slugEditable(page({ status: "draft", is_required: true }), { owner: false }, 0)).toBe(
      false,
    );
  });
});

describe("editNote", () => {
  const note = (over: object, owner: boolean) => editNote(page(over), { owner });

  it("tells Staff why a form is read-only, or what a save does", () => {
    expect(note({ is_required: true }, false)).toMatch(/Zorunlu.*yalnızca sahip/);
    expect(note({ status: "pending_approval" }, false)).toMatch(/geri çekin/);
    expect(note({ status: "unpublished" }, false)).toMatch(/yalnızca sahip/);
    expect(note({ status: "published" }, false)).toMatch(/sahibin onayına gider/);
    expect(note({ status: "draft" }, false)).toBeNull();
  });

  it("leaves the Owner with the waiting-change notice only", () => {
    expect(note({}, true)).toBeNull();
    expect(note({ has_pending_change: true }, true)).toBe(
      editBlockedText({ has_pending_change: true }),
    );
  });
});
