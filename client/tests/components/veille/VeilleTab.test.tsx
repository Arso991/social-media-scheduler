import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, waitFor, within } from "@testing-library/react";
import VeilleTab from "../../../src/components/veille/VeilleTab";
import api from "../../../src/api/axios";
import { logIn, renderAt } from "../../render";

vi.mock("../../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), defaults: { headers: { common: {} } } },
}));

const DAY = 86_400_000;
const READY = {
  status: "ready",
  week: "2026-12-14T00:00:00.000Z",
  webMissing: false,
  summary: "Le café filtre revient.",
  tips: ["Posez une question", "Publiez à 9 h"],
  webItems: [{ title: "Le rituel du filtre", url: "https://a.fr/filtre", source: "a.fr", why: "Court et visuel" }],
  ideas: ["Votre café des fêtes ?", "3 erreurs de mouture", "Un client raconte"],
  style: "Phrases courtes et chaleureuses.",
  sources: [{ title: "Le rituel du filtre", url: "https://a.fr/filtre" }],
};
const post = (id: string, content: string, reactions: number, daysAgo: number, tone?: string) => ({
  _id: id,
  content,
  tone,
  publishedAt: new Date(Date.now() - daysAgo * DAY).toISOString(),
  networks: [
    { platform: "facebook", metrics: { views: 100, reactions, comments: 0, shares: 0, saves: null }, metricsAt: new Date().toISOString() },
  ],
});
let posts: unknown[] = [];
const show = () => renderAt("/analyses", <Route path="/analyses" element={<VeilleTab />} />);

describe("VeilleTab", () => {
  beforeEach(() => {
    logIn();
    localStorage.removeItem("veilleSeen");
    posts = [
      post("r1", "Promo de Noël", 30, 5, "creative"),
      post("r2", "Atelier", 20, 10),
      post("r3", "Coulisses", 10, 20),
      post("o1", "Ancien 1", 10, 35),
      post("o2", "Ancien 2", 10, 40),
      post("o3", "Ancien 3", 10, 50),
    ];
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) =>
      url === "/api/veille" ? { data: READY } : { data: { days: 90, posts } },
    );
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: { refreshed: 0 } });
  });

  it("puts the user's best post and the web content under À fort impact, each with its own link", async () => {
    show();

    const impact = await screen.findByRole("list", { name: "À fort impact" });
    const items = within(impact).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Promo de Noël");
    const own = new URL(within(items[0]).getByRole("link", { name: /Faire dans le même style/ }).getAttribute("href")!, "http://x");
    expect(own.pathname).toBe("/ai-composer");
    expect(own.searchParams.get("idea")).toContain("Promo de Noël");
    expect(own.searchParams.get("idea")).toContain("Phrases courtes et chaleureuses.");
    expect(own.searchParams.get("tone")).toBe("creative");

    const web = items.find((li) => li.textContent?.includes("Le rituel du filtre"))!;
    expect(within(web).getByRole("link", { name: /Le rituel du filtre/ })).toHaveAttribute("href", "https://a.fr/filtre");
    const like = new URL(within(web).getByRole("link", { name: /Faire dans le même style/ }).getAttribute("href")!, "http://x");
    expect(like.searchParams.get("idea")).toContain("Le rituel du filtre");
  });

  it("turns each idea into a prefilled composer link", async () => {
    show();

    const ideas = await screen.findByRole("list", { name: "Idées pour cette semaine" });
    const first = within(ideas).getAllByRole("link")[0];
    expect(new URL(first.getAttribute("href")!, "http://x").searchParams.get("idea")).toBe("Votre café des fêtes ?");
  });

  it("shows the progress per post with its direction", async () => {
    show();

    const block = await screen.findByRole("region", { name: "Vos progrès" });
    await waitFor(() => expect(block).toHaveTextContent("+100 %"));
    expect(block).toHaveTextContent("20");
    expect(block).toHaveTextContent("contre 10");
  });

  it("does not show a change without enough posts", async () => {
    posts = posts.slice(0, 2);
    show();

    const block = await screen.findByRole("region", { name: "Vos progrès" });
    await waitFor(() => expect(block).toHaveTextContent("Pas encore assez de posts"));
    expect(block).not.toHaveTextContent("%");
  });

  it("remembers last week's veille was seen while this week's is prepared", async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) =>
      url === "/api/veille" ? { data: { status: "pending", latest: READY } } : { data: { days: 90, posts } },
    );
    show();

    expect(await screen.findByText("Le café filtre revient.")).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem("veilleSeen")).toBe(READY.week));
  });

  it("refreshes the figures on opening and remembers the veille was seen", async () => {
    show();

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/stats/refresh"));
    await waitFor(() => expect(localStorage.getItem("veilleSeen")).toBe(READY.week));
  });
});
