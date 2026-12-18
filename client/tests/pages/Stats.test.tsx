import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Stats from "../../src/pages/Stats";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), defaults: { headers: { common: {} } } },
}));

const routes = <Route path="/stats" element={<Stats />} />;
const metrics = (reactions: number, views: number | null = null) => ({
  views, reactions, comments: 1, shares: 0, saves: null,
});
const post = (id: string, content: string, reactions: number, views: number | null = null, tone?: string) => ({
  _id: id,
  content,
  publishedAt: new Date(Date.now() - 86_400_000).toISOString(),
  tone,
  networks: [{ platform: "facebook", metrics: metrics(reactions, views) }],
});

let posts: unknown[] = [];
let refreshed = 0;

describe("Stats page", () => {
  beforeEach(() => {
    logIn();
    posts = [post("p1", "Petit post", 2), post("p2", "Gros succès du mois", 40, null, "creative")];
    refreshed = 0;
    vi.mocked(api.get).mockReset().mockImplementation(async () => ({ data: { days: 30, posts } }));
    vi.mocked(api.post).mockReset().mockImplementation(async () => ({ data: { refreshed } }));
  });

  it("puts the best post first, with a way to write another alike", async () => {
    renderAt("/stats", routes);

    const best = await screen.findByRole("list", { name: "Vos meilleurs posts" });
    const items = within(best).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Gros succès du mois");
    const redo = within(items[0]).getByRole("link", { name: "Refaire dans ce style" });
    const href = new URL(redo.getAttribute("href")!, "http://x");
    expect(href.pathname).toBe("/ai-composer");
    expect(href.searchParams.get("idea")).toContain("Gros succès du mois");
    expect(href.searchParams.get("tone")).toBe("creative");
  });

  it("explains why views are missing", async () => {
    renderAt("/stats", routes);

    expect(await screen.findByText(/Vues disponibles après validation par Meta/)).toBeInTheDocument();
  });

  it("reads the figures again, then shows the new ones", async () => {
    refreshed = 1;
    renderAt("/stats", routes);

    vi.mocked(api.post).mockImplementation(async () => {
      posts = [post("p3", "Chiffres tout neufs", 7)];
      return { data: { refreshed } };
    });
    renderAt("/stats", routes);

    expect(await screen.findAllByText("Chiffres tout neufs")).not.toHaveLength(0);
  });

  it("switches to 90 days without reading the figures again", async () => {
    renderAt("/stats", routes);
    await screen.findByRole("list", { name: "Vos meilleurs posts" });
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));

    await userEvent.click(screen.getByRole("button", { name: "90 jours" }));

    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith("/api/stats", { params: { days: 90 } }));
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it("shows a dash, not a zero, for figures Meta has not given", async () => {
    renderAt("/stats", routes);

    const views = (await screen.findByText("Vues", { selector: "p" })).parentElement!;
    expect(within(views).getAllByText("—").length).toBeGreaterThan(0);
    expect(within(views).queryByText("0")).not.toBeInTheDocument();
  });

  it("says when the figures could not be loaded, and tries again", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error("offline"));
    renderAt("/stats", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Réessayer" }));

    expect(await screen.findByRole("list", { name: "Vos meilleurs posts" })).toBeInTheDocument();
  });

  it("invites to publish when nothing was published", async () => {
    posts = [];
    renderAt("/stats", routes);

    expect(await screen.findByText("Aucun post publié sur Facebook ou Instagram pendant cette période.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Rédiger un post" })).toHaveAttribute("href", "/ai-composer");
  });
});
