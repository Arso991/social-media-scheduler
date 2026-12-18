import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { Veille } from "../../models/Veille.js";
import { AIUnavailableError } from "../../services/ai/textModel.js";
import { buildPersonalPart, searchSector, summarizeWeb } from "../../services/veille/buildVeille.js";
import { weekStart } from "../../services/veille/week.js";
import { createUser } from "../helpers.js";

vi.mock("../../services/veille/buildVeille.js", () => ({
  searchSector: vi.fn(),
  summarizeWeb: vi.fn(),
  buildPersonalPart: vi.fn(),
}));

const search = vi.mocked(searchSector);
const web = vi.mocked(summarizeWeb);
const personal = vi.mocked(buildPersonalPart);
const WEB = {
  summary: "Le café filtre revient.",
  webItems: [{ title: "Filtre", url: "https://a.fr/filtre", source: "a.fr", why: "Court" }],
  sources: [{ title: "Filtre", url: "https://a.fr/filtre" }],
};
const RESULTS = [{ title: "Filtre", url: "https://a.fr/filtre", content: "c", publishedAt: null }];
const PERSONAL = { tips: ["Posez une question"], ideas: ["a", "b", "c"], style: "Phrases courtes" };
const business = { sector: "food", description: "Torréfacteur" };
const HOUR = 3_600_000;

const getVeille = (auth: string) => request(app).get("/api/veille").set("Authorization", auth);
// Waits until the background generation is over
const settled = async (auth: string) => {
  let body: any;
  await vi.waitFor(async () => {
    body = (await getVeille(auth)).body;
    expect(body.status).not.toBe("pending");
  });
  return body;
};
const backdate = (user: any, ms: number) =>
  Veille.updateOne({ user: user._id, week: weekStart() }, { $set: { attemptedAt: new Date(Date.now() - ms) } });

describe("veille", () => {
  beforeEach(() => {
    search.mockReset().mockResolvedValue(RESULTS);
    web.mockReset().mockResolvedValue(WEB);
    personal.mockReset().mockResolvedValue(PERSONAL);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("prepares the week's veille once, then serves it", async () => {
    const { auth } = await createUser({ business });

    expect((await getVeille(auth)).body.status).toBe("pending");
    const body = await settled(auth);

    expect(body).toMatchObject({ status: "ready", webMissing: false, ...WEB, ...PERSONAL });
    expect(personal).toHaveBeenCalledTimes(1);
    expect(personal.mock.calls[0][2]).toBe(WEB.summary);
  });

  it("starts one generation for two requests at the same time", async () => {
    const { auth } = await createUser({ business });

    await Promise.all([getVeille(auth), getVeille(auth)]);
    await settled(auth);

    expect(search).toHaveBeenCalledTimes(1);
  });

  it("reading the veille again costs nothing", async () => {
    const { auth } = await createUser({ business });
    await getVeille(auth);
    await settled(auth);

    for (let i = 0; i < 3; i++) await getVeille(auth);

    expect(search).toHaveBeenCalledTimes(1);
    expect(web).toHaveBeenCalledTimes(1);
    expect(personal).toHaveBeenCalledTimes(1);
  });

  it("asks for an activity first", async () => {
    const { auth } = await createUser();

    expect((await getVeille(auth)).body).toEqual({ status: "noBusiness" });
    expect(search).not.toHaveBeenCalled();
  });

  it("tries again after a failure, at most once an hour", async () => {
    const { user, auth } = await createUser({ business });
    personal.mockRejectedValueOnce(new AIUnavailableError("down"));
    await getVeille(auth);
    expect((await settled(auth)).status).toBe("failed");

    await getVeille(auth);
    expect(personal).toHaveBeenCalledTimes(1);

    await backdate(user, HOUR + 60_000);
    await getVeille(auth);
    expect((await settled(auth)).status).toBe("ready");
    expect(personal).toHaveBeenCalledTimes(2);
  });

  it("never searches again once the results are kept, even when the summary failed", async () => {
    const { user, auth } = await createUser({ business });
    web.mockRejectedValueOnce(new AIUnavailableError("down"));
    await getVeille(auth);
    expect(await settled(auth)).toMatchObject({ status: "ready", webMissing: true });

    await backdate(user, HOUR + 60_000);
    await getVeille(auth);
    await vi.waitFor(async () => expect((await getVeille(auth)).body.webMissing).toBe(false));

    expect(search).toHaveBeenCalledTimes(1);
    expect(web).toHaveBeenCalledTimes(2);
  });

  it("reuses the kept results when restarting after a failure", async () => {
    const { user, auth } = await createUser({ business });
    personal.mockRejectedValueOnce(new AIUnavailableError("down"));
    await getVeille(auth);
    expect((await settled(auth)).status).toBe("failed");

    await backdate(user, HOUR + 60_000);
    await getVeille(auth);
    expect((await settled(auth)).status).toBe("ready");

    expect(search).toHaveBeenCalledTimes(1);
  });

  it("does not let a generation cut short overwrite the one that replaced it", async () => {
    const { user, auth } = await createUser({ business });
    let failLate!: () => void;
    personal.mockImplementationOnce(() => new Promise((_, reject) => (failLate = () => reject(new Error("late")))));
    await getVeille(auth);
    await vi.waitFor(() => expect(failLate).toBeDefined());

    await Veille.updateOne({ user: user._id }, { $set: { attemptedAt: new Date(Date.now() - 6 * 60_000) } });
    await getVeille(auth);
    expect((await settled(auth)).status).toBe("ready");

    failLate();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((await getVeille(auth)).body.status).toBe("ready");
  });

  it("restarts a generation left pending", async () => {
    const { user, auth } = await createUser({ business });
    await Veille.create({ user: user._id, week: weekStart(), status: "pending", attemptedAt: new Date(Date.now() - 6 * 60_000) });

    await getVeille(auth);

    expect((await settled(auth)).status).toBe("ready");
  });

  it("keeps the veille without web, then retries only the web part", async () => {
    const { user, auth } = await createUser({ business });
    search.mockResolvedValue(null);
    await getVeille(auth);
    expect(await settled(auth)).toMatchObject({ status: "ready", webMissing: true, summary: "" });

    search.mockResolvedValue(RESULTS);
    await backdate(user, HOUR + 60_000);
    await getVeille(auth);
    await vi.waitFor(async () => expect((await getVeille(auth)).body.webMissing).toBe(false));

    expect((await getVeille(auth)).body.summary).toBe(WEB.summary);
    expect(personal).toHaveBeenCalledTimes(1);
  });

  it("stops retrying the web part after 3 attempts", async () => {
    const { user, auth } = await createUser({ business });
    search.mockResolvedValue(null);
    await getVeille(auth);
    await settled(auth);

    for (let i = 0; i < 4; i++) {
      await backdate(user, HOUR + 60_000);
      await getVeille(auth);
      await vi.waitFor(async () => {
        const doc = await Veille.findOne({ user: user._id });
        expect(doc?.attemptedAt.getTime()).toBeGreaterThan(Date.now() - HOUR);
      }).catch(() => {});
    }

    expect(search).toHaveBeenCalledTimes(4); // the first generation, then 3 retries
  });

  it("starts a new veille on Monday and keeps last week's on screen meanwhile", async () => {
    const { user, auth } = await createUser({ business });
    const lastWeek = new Date(weekStart().getTime() - 7 * 86_400_000);
    await Veille.create({ user: user._id, week: lastWeek, status: "ready", attemptedAt: lastWeek, ...WEB, ...PERSONAL, summary: "La semaine passée" });
    let release!: () => void;
    personal.mockImplementationOnce(() => new Promise((resolve) => (release = () => resolve(PERSONAL))));

    const body = (await getVeille(auth)).body;

    expect(body.status).toBe("pending");
    expect(body.latest).toMatchObject({ summary: "La semaine passée", week: lastWeek.toISOString() });
    await vi.waitFor(() => expect(release).toBeDefined());
    release();
    expect(await settled(auth)).toMatchObject({ status: "ready", summary: WEB.summary });
    expect(await Veille.countDocuments({ user: user._id })).toBe(2);
  });

  it("shows nobody else's veille", async () => {
    const { auth } = await createUser({ business });
    const { auth: otherAuth } = await createUser({ business: { sector: "beauty" } });
    await getVeille(auth);
    await settled(auth);

    expect((await getVeille(otherAuth)).body.status).toBe("pending");
    await settled(otherAuth);
    expect(search).toHaveBeenCalledTimes(2);
  });
});
