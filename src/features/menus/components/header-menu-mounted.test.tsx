// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { MenuNode } from "../menu-link";
import { DesktopHeaderMenu } from "./header-menu";

const root = createRootRoute();
const router = createRouter({
  routeTree: root.addChildren([
    createRoute({ getParentRoute: () => root, path: "/kategori/$slug" }),
  ]),
  history: createMemoryHistory({ initialEntries: ["/"] }),
});

const node = (label: string, url: string, children: MenuNode[] = []): MenuNode => ({
  label,
  url,
  external: false,
  image_url: null,
  children,
});

afterEach(cleanup);

// Closed panels left mounted are Radix dismiss layers: a press inside the open panel counts as
// outside the others and closes it on mouse-down, so the click never lands (found by the
// category-menu e2e on `dev`). They are mounted for the server HTML and removed once hydrated.
describe("DesktopHeaderMenu in the browser", () => {
  it("keeps no closed panel mounted once it has rendered", () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterContextProvider router={router}>
          <DesktopHeaderMenu
            items={[node("Giyim", "/kategori/giyim", [node("Elbise", "/kategori/elbise")])]}
          />
        </RouterContextProvider>
      </QueryClientProvider>,
    );
    expect(container.querySelector('a[href="/kategori/elbise"]')).toBeNull();
    expect(container.querySelector('a[href="/kategori/giyim"]')).toBeNull();
  });
});
