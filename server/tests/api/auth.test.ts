import { describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { createUser } from "../helpers.js";

const account = { name: "Awa", email: "awa@example.com", password: "motdepasse1" };

describe("POST /api/auth/register", () => {
  it("creates the user and returns a session token, without the password", async () => {
    const res = await request(app).post("/api/auth/register").send(account);

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.data).toMatchObject({ name: "Awa", email: "awa@example.com" });
    expect(res.body.data.password).toBeUndefined();
  });

  it("refuses an email that is already registered", async () => {
    await request(app).post("/api/auth/register").send(account);
    const res = await request(app).post("/api/auth/register").send(account);
    expect(res.status).toBe(400);
  });
});

describe("POST /api/auth/login", () => {
  it("logs in with the right password, without returning it", async () => {
    await request(app).post("/api/auth/register").send(account);
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: account.email, password: account.password });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.data.password).toBeUndefined();
  });

  it("refuses a wrong password", async () => {
    await request(app).post("/api/auth/register").send(account);
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: account.email, password: "wrong" });
    expect(res.status).toBe(401);
  });

  it("refuses an unknown email", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: "x" });
    expect(res.status).toBe(401);
  });
});

describe("protected routes", () => {
  it("refuse a request without a token", async () => {
    const res = await request(app).get("/api/posts");
    expect(res.status).toBe(401);
  });

  it("refuse a forged token", async () => {
    const res = await request(app).get("/api/posts").set("Authorization", "Bearer forged");
    expect(res.status).toBe(401);
  });

  it("accept the token returned at login", async () => {
    const { auth } = await createUser();
    const res = await request(app).get("/api/posts").set("Authorization", auth);
    expect(res.status).toBe(200);
  });
});
