// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ReleaseLine } from "./release-line";

afterEach(cleanup);

it("says which release the store runs", () => {
  render(<ReleaseLine release="v0.22.0" />);

  expect(screen.getByText("Sürüm v0.22.0")).toBeTruthy();
});

it("shows nothing without a release name", () => {
  const { container } = render(<ReleaseLine release={null} />);

  expect(container.textContent).toBe("");
});
