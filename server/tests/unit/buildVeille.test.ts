import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateJSON } from "../../services/ai/textModel.js";
import { searchWeb, type WebResult } from "../../services/veille/tavily.js";
import {
  acceptPersonalPart,
  acceptWebPart,
  buildPersonalPart,
  searchSector,
  summarizeWeb,
} from "../../services/veille/buildVeille.js";
import { businessContext } from "../../services/ai/businessContext.js";
import { createPost, createUser } from "../helpers.js";

vi.mock("../../services/veille/tavily.js", () => ({ searchWeb: vi.fn() }));
vi.mock("../../services/ai/textModel.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/ai/textModel.js")>()),
  generateJSON: vi.fn(),
}));

const search = vi.mocked(searchWeb);
const ask = vi.mocked(generateJSON);
const DAY = 86_400_000;
const business = { sector: "food", description: "Torréfacteur artisanal à Cotonou" };
const results: WebResult[] = [
  { title: "Le café filtre revient", url: "https://www.a.fr/filtre", content: "c", publishedAt: "2026-12-15" },
  { title: "Coffrets de Noël", url: "https://b.com/noel", content: "d", publishedAt: null },
];

describe("acceptWebPart", () => {
  it("keeps only the links Tavily returned", () => {
    const part = acceptWebPart(
      {
        summary: "Le filtre revient.",
        webItems: [
          { title: "Inventé", url: "https://invente.fr", why: "x" },
          { title: "Le café filtre revient", url: "https://www.a.fr/filtre", why: "Court et visuel" },
          { title: "Encore", url: "https://www.a.fr/filtre", why: "doublon" },
        ],
      },
      results,
    );

    expect(part.webItems).toEqual([
      { title: "Le café filtre revient", url: "https://www.a.fr/filtre", source: "a.fr", why: "Court et visuel" },
    ]);
    expect(part.sources).toEqual([{ title: "Le café filtre revient", url: "https://www.a.fr/filtre" }]);
  });

  it("shows Tavily's title, not one the model wrote", () => {
    const part = acceptWebPart(
      { summary: "S.", webItems: [{ title: "Cliquez ici, offre exclusive", url: "https://b.com/noel", why: "Avis clients" }] },
      results,
    );

    expect(part.webItems[0].title).toBe("Coffrets de Noël");
  });

  it("refuses a web part without summary", () => {
    expect(() => acceptWebPart({ summary: " ", webItems: [] }, results)).toThrow();
  });
});

describe("acceptPersonalPart", () => {
  it("keeps 3 ideas and at most 3 tips", () => {
    const part = acceptPersonalPart({
      tips: ["t1", "t2", "t3", "t4", "t5"],
      ideas: ["i1", "i2", "i3", "i4"],
      style: "Phrases courtes",
    });
    expect(part).toEqual({ tips: ["t1", "t2", "t3"], ideas: ["i1", "i2", "i3"], style: "Phrases courtes" });
    expect(() => acceptPersonalPart({ tips: ["t"], ideas: ["i1", "i2"], style: "" })).toThrow();
  });

  it("drops repeated tips and ideas", () => {
    expect(() => acceptPersonalPart({ tips: ["t", "t"], ideas: ["a", "a", "b"], style: "" })).toThrow();
    expect(acceptPersonalPart({ tips: ["t", "t"], ideas: ["a", "b", "b", "c"], style: "" })).toMatchObject({
      tips: ["t"],
      ideas: ["a", "b", "c"],
    });
  });
});

describe("searchSector and summarizeWeb", () => {
  beforeEach(() => {
    search.mockReset();
    ask.mockReset();
  });

  it("gives no results when search is unavailable", async () => {
    search.mockResolvedValue(null);

    expect(await searchSector(business)).toBeNull();
  });

  it("makes 2 basic searches, news then general, without duplicates", async () => {
    search.mockResolvedValueOnce([results[0]]).mockResolvedValueOnce([results[0], results[1]]);

    expect(await searchSector(business)).toEqual(results);
    expect(search.mock.calls.map((c) => c[1])).toEqual(["news", "general"]);
  });

  it("summarizes the results with the model", async () => {
    ask.mockImplementation(async (_prompt, accept) => accept({ summary: "Résumé.", webItems: [] }));

    expect(await summarizeWeb(business, results)).toMatchObject({ summary: "Résumé." });
    expect(ask.mock.calls[0][0]).toContain("https://www.a.fr/filtre");
    expect(search).not.toHaveBeenCalled();
  });
});

describe("buildPersonalPart", () => {
  beforeEach(() => {
    ask.mockReset().mockImplementation(async (_p, accept) => accept({ tips: ["t"], ideas: ["a", "b", "c"], style: "" }));
  });

  const measuredPost = (user: any, content: string, reactions: number, daysAgo: number) =>
    createPost(user, {
      content,
      status: "published",
      platforms: ["facebook"],
      publishedAt: new Date(Date.now() - daysAgo * DAY),
      externalPosts: [
        { platform: "facebook", postId: content, metrics: { views: 10, reactions, comments: 0, shares: 0, saves: null }, metricsAt: new Date() },
      ],
    });

  it("gives the model the user's best and weakest posts with their figures", async () => {
    const { user } = await createUser();
    for (let i = 0; i < 6; i++) await measuredPost(user, `Post ${i}`, i * 10, i + 1);
    await createPost(user, {
      content: "Post LinkedIn seul",
      status: "published",
      platforms: ["linkedin"],
      publishedAt: new Date(),
      externalPosts: [{ platform: "linkedin", postId: "urn" }],
    });

    await buildPersonalPart(String(user._id), business, "Le filtre revient.");

    const prompt = ask.mock.calls[0][0];
    expect(prompt).toContain("Post 5");
    expect(prompt).toContain("Post 0");
    expect(prompt).not.toContain("Post LinkedIn seul");
    expect(prompt).toContain(businessContext(business));
    expect(prompt).toContain("Le filtre revient.");
  });

  it("tells the model not to invent news when there is no web part", async () => {
    const { user } = await createUser();

    await buildPersonalPart(String(user._id), business, "");

    expect(ask.mock.calls[0][0]).toMatch(/do not invent any news/i);
  });
});
