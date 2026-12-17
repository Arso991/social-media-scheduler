import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { runScheduler } from "../../services/schedulerService.js";

vi.mock("../../services/schedulerService.js", () => ({
  runScheduler: vi.fn().mockResolvedValue({ processed: 0, skipped: false }),
}));

describe("POST /api/cron/publish", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "cron-secret";
  });
  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it("runs the scheduler for the caller holding CRON_SECRET", async () => {
    const res = await request(app)
      .post("/api/cron/publish")
      .set("Authorization", "Bearer cron-secret");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ processed: 0, skipped: false });
    expect(runScheduler).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["no secret", undefined],
    ["a wrong secret", "Bearer nope"],
    ["a user session token", "Bearer eyJhbGciOiJIUzI1NiJ9.e30.x"],
  ])("refuses %s", async (_label, header) => {
    const req = request(app).post("/api/cron/publish");
    const res = await (header ? req.set("Authorization", header) : req);
    expect(res.status).toBe(401);
    expect(runScheduler).not.toHaveBeenCalled();
  });

  it("refuses everyone when CRON_SECRET is not configured", async () => {
    delete process.env.CRON_SECRET;
    const res = await request(app).post("/api/cron/publish").set("Authorization", "Bearer ");
    expect(res.status).toBe(401);
  });
});
