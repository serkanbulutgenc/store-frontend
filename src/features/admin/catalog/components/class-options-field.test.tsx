// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import type { OptionOut } from "../queries";
import { ClassOptionsField } from "./class-options-field";

afterEach(cleanup);

const opt = (id: number, name: string, meaning: string) =>
  ({ id, name, meaning, class_count: 0, values: [] }) satisfies OptionOut;
const options = [opt(1, "Renk", "colour"), opt(2, "Beden", "size"), opt(3, "Desen", "pattern")];

let latest = "[]";
function Harness({ start = "[]", disabled = false }: { start?: string; disabled?: boolean }) {
  const [value, setValue] = useState(start);
  latest = value;
  return (
    <ClassOptionsField
      bound={{ value, onChange: (e) => setValue(e.target.value) }}
      options={options}
      disabled={disabled}
    />
  );
}

it("says a class with no Options gets one automatic Variant", () => {
  render(<Harness />);
  expect(screen.getByText(/tek bir varyantı olur/)).toBeTruthy();
});

it("adds Options in order, at most three, and then offers no more", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  for (let n = 0; n < 3; n++)
    await user.click(screen.getByRole("button", { name: "Seçenek ekle" }));
  expect(JSON.parse(latest).map((p: { option_id: number }) => p.option_id)).toEqual([1, 2, 3]);
  expect(screen.queryByRole("button", { name: "Seçenek ekle" })).toBeNull();
});

it("lets only one Option change the Photos", async () => {
  const user = userEvent.setup();
  render(
    <Harness
      start={JSON.stringify([
        { option_id: 1, changes_photos: true },
        { option_id: 2, changes_photos: false },
      ])}
    />,
  );
  await user.click(screen.getAllByRole("checkbox")[1] as HTMLElement);
  expect(JSON.parse(latest).map((p: { changes_photos: boolean }) => p.changes_photos)).toEqual([
    false,
    true,
  ]);
});

it("moves and removes a pick", async () => {
  const user = userEvent.setup();
  render(
    <Harness
      start={JSON.stringify([
        { option_id: 1, changes_photos: false },
        { option_id: 2, changes_photos: false },
      ])}
    />,
  );
  await user.click(screen.getByRole("button", { name: "1. seçeneği aşağı taşı" }));
  expect(JSON.parse(latest).map((p: { option_id: number }) => p.option_id)).toEqual([2, 1]);
  await user.click(screen.getByRole("button", { name: "1. seçeneği kaldır" }));
  expect(JSON.parse(latest).map((p: { option_id: number }) => p.option_id)).toEqual([1]);
});

it("cannot be changed when locked", () => {
  render(<Harness start={JSON.stringify([{ option_id: 1, changes_photos: false }])} disabled />);
  expect(screen.queryByRole("button", { name: "Seçenek ekle" })).toBeNull();
  expect(screen.queryByRole("button", { name: /kaldır/ })).toBeNull();
  expect((screen.getByRole("checkbox") as HTMLInputElement).disabled).toBe(true);
});
