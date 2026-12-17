import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

// The allowed origins are read when the app is built: set them first
vi.hoisted(() => {
  process.env.CLIENT_URL = "https://calenpost.vercel.app, https://calenpost.com/";
});
const { default: app } = await import("../../app.js");

describe("production safeguards", () => {
  afterEach(() => {
    process.env.NODE_ENV = "test";
  });

  it("answers the host's health check", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("lets only our own sites call the API from a browser", async () => {
    const ours = await request(app).get("/api/health").set("Origin", "https://calenpost.com");
    const other = await request(app).get("/api/health").set("Origin", "https://evil.example");

    expect(ours.headers["access-control-allow-origin"]).toBe("https://calenpost.com");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("slows down password guessing on sign-in", async () => {
    process.env.NODE_ENV = "production";
    const attempt = () =>
      request(app).post("/api/auth/login").send({ email: "x@example.com", password: "mauvais" });

    for (let i = 0; i < 10; i++) expect((await attempt()).status).not.toBe(429);
    const blocked = await attempt();

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/Trop de tentatives/);
  });
});
