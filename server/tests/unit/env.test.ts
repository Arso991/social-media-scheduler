import { describe, expect, it } from "vitest";
import { allowedOrigins, clientOrigin, envProblems } from "../../config/env.js";

const base = { MONGODB_URI: "mongodb://x", JWT_SECRET: "s", ZERNIO_API_KEY: "z" };

describe("envProblems", () => {
  it("accepts a development setup with the three required variables", () => {
    expect(envProblems(base)).toEqual([]);
  });

  it("names each missing required variable", () => {
    expect(envProblems({})).toEqual(["MONGODB_URI manque", "JWT_SECRET manque", "ZERNIO_API_KEY manque"]);
  });

  it("asks more in production: a long secret and the site's address", () => {
    const problems = envProblems({ ...base, NODE_ENV: "production" });
    expect(problems.join(" ")).toMatch(/JWT_SECRET est trop court/);
    expect(problems.join(" ")).toMatch(/CLIENT_URL manque/);
    expect(
      envProblems({ ...base, NODE_ENV: "production", JWT_SECRET: "a".repeat(64), CLIENT_URL: "https://c.app" }),
    ).toEqual([]);
  });

  it("requires CRON_SECRET with an external scheduler", () => {
    expect(envProblems({ ...base, SCHEDULER_MODE: "external" })).toEqual([
      "CRON_SECRET manque : il est obligatoire avec SCHEDULER_MODE=external",
    ]);
  });
});

describe("allowedOrigins", () => {
  it("splits CLIENT_URL and drops trailing slashes", () => {
    expect(allowedOrigins({ CLIENT_URL: " https://a.app/ ,https://b.com" })).toEqual(["https://a.app", "https://b.com"]);
    expect(allowedOrigins({})).toEqual([]);
  });
});

describe("clientOrigin", () => {
  const env = { CLIENT_URL: "https://a.app,https://b.com" };
  it("returns to the site the request came from, when it is ours", () => {
    expect(clientOrigin("https://b.com", env)).toBe("https://b.com");
  });
  it("falls back to our first site for an unknown or missing origin", () => {
    expect(clientOrigin("https://evil.example", env)).toBe("https://a.app");
    expect(clientOrigin(undefined, env)).toBe("https://a.app");
  });
  it("trusts any origin in development, and fails clearly without any", () => {
    expect(clientOrigin("http://localhost:5173", {})).toBe("http://localhost:5173");
    expect(() => clientOrigin(undefined, {})).toThrow(/CLIENT_URL/);
  });
});
