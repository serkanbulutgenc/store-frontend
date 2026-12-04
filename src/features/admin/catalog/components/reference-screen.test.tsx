// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ReferenceScreen } from "./reference-screen";

afterEach(cleanup);

const extra = vi.fn();

async function open(canDelete: boolean) {
  const user = userEvent.setup();
  render(
    <ReferenceScreen
      title="Markalar"
      singular="marka"
      rows={[{ id: 1, name: "Nike" }]}
      canManage
      search={{ page: 1, size: 10 }}
      onSearchChange={() => {}}
      canDelete={canDelete}
      columns={[{ header: "Ad", cell: (r) => r.name }]}
      fields={[{ name: "name", label: "Ad" }]}
      schema={z.object({ name: z.string() }) as never}
      defaults={() => ({ name: "" })}
      save={async () => undefined}
      rowActions={() => [{ label: "Özellikler", onSelect: extra }]}
      remove={{ run: async () => undefined }}
    />,
  );
  expect(screen.queryByRole("button", { name: "Düzenle" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Nike işlemleri" }));
  return user;
}

const items = () => screen.getAllByRole("menuitem").map((i) => i.textContent);

describe("reference row menu", () => {
  it("holds every row button, delete only for who may delete", async () => {
    await open(true);
    expect(items()).toEqual(["Özellikler", "Düzenle", "Sil"]);
    cleanup();
    await open(false);
    expect(items()).toEqual(["Özellikler", "Düzenle"]);
  });

  it("runs the screen's own action", async () => {
    const user = await open(false);
    await user.click(screen.getByRole("menuitem", { name: "Özellikler" }));
    expect(extra).toHaveBeenCalled();
  });
});
