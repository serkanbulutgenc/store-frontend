import { describe, expect, it } from "vitest";
import { parseEnv } from "@/env";

describe("parseEnv", () => {
  it("accepts a valid environment", () => {
    const env = parseEnv({ API_INTERNAL_URL: "http://api:8000", SESSION_COOKIE_NAME: "s" });
    expect(env.SESSION_COOKIE_NAME).toBe("s");
  });

  it("rejects a missing or malformed value", () => {
    expect(() => parseEnv({ SESSION_COOKIE_NAME: "s" })).toThrow(/API_INTERNAL_URL/);
    expect(() => parseEnv({ API_INTERNAL_URL: "nope", SESSION_COOKIE_NAME: "s" })).toThrow(
      /Invalid environment/,
    );
    expect(() =>
      parseEnv({ API_INTERNAL_URL: "http://api:8000", SESSION_COOKIE_NAME: "" }),
    ).toThrow(/SESSION_COOKIE_NAME/);
  });
});

describe("parseEnv in production", () => {
  const server = {
    NODE_ENV: "production",
    API_INTERNAL_URL: "http://api:5000",
    SESSION_COOKIE_NAME: "s",
  };

  it("needs the public address", () => {
    expect(() => parseEnv(server)).toThrow(/SITE_URL/);
  });

  it.each([
    "https://localhost:3000",
    "https://shop.localhost",
    "https://localhost.",
    "https://127.0.0.1",
    "https://[::1]:3000",
    "http://auraagiyim.com",
  ])("refuses %s", (address) => {
    expect(() => parseEnv({ ...server, SITE_URL: address })).toThrow(/SITE_URL/);
  });

  it("accepts a public https address", () => {
    expect(parseEnv({ ...server, SITE_URL: "https://auraagiyim.com" }).SITE_URL).toBe(
      "https://auraagiyim.com",
    );
    // A name that only starts like a loopback address is a real domain.
    expect(() => parseEnv({ ...server, SITE_URL: "https://127.example.com" })).not.toThrow();
  });

  it("lets the dev stack run without a public address", () => {
    expect(() => parseEnv({ ...server, DEV_STACK: "True" })).not.toThrow();
    expect(() =>
      parseEnv({ ...server, DEV_STACK: "True", SITE_URL: "http://localhost:8080" }),
    ).not.toThrow();
  });
});
