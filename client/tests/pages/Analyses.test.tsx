import { beforeEach, describe, expect, it, vi } from "vitest";
import { Navigate, Route } from "react-router-dom";
import { screen } from "@testing-library/react";
import Analyses from "../../src/pages/Analyses";
import Stats from "../../src/pages/Stats";
import Sidebar from "../../src/components/Sidebar";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), defaults: { headers: { common: {} } } },
}));
vi.mock("../../src/components/veille/VeilleTab", () => ({ default: () => <p>Contenu de la veille</p> }));

// The same routes as App.tsx
const routes = (
  <>
    <Route path="/analyses" element={<Analyses />}>
      <Route index element={<p>Contenu de la veille</p>} />
      <Route path="statistiques" element={<Stats />} />
    </Route>
    <Route path="/stats" element={<Navigate to="/analyses/statistiques" replace />} />
  </>
);

const statsPost = {
  _id: "p1",
  content: "Gros succès",
  publishedAt: new Date(Date.now() - 86_400_000).toISOString(),
  networks: [{ platform: "facebook", metrics: { views: 5, reactions: 9, comments: 1, shares: 0, saves: null } }],
};

describe("Analyses page", () => {
  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockResolvedValue({ data: { days: 30, posts: [statsPost] } });
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: { refreshed: 0 } });
  });

  it("opens the veille tab by default", () => {
    renderAt("/analyses", routes);

    expect(screen.getByRole("heading", { name: "Analyses" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Veille de la semaine" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Contenu de la veille")).toBeInTheDocument();
  });

  it("opens the statistics tab from its address", async () => {
    renderAt("/analyses/statistiques", routes);

    expect(screen.getByRole("link", { name: "Statistiques" })).toHaveAttribute("aria-current", "page");
    expect(await screen.findByRole("list", { name: "Vos meilleurs posts" })).toBeInTheDocument();
  });

  it("sends the old address to the statistics tab", async () => {
    renderAt("/stats", routes);

    expect(await screen.findByRole("list", { name: "Vos meilleurs posts" })).toBeInTheDocument();
  });
});

describe("Sidebar", () => {
  it("leads to Analyses instead of Statistiques", () => {
    logIn();
    renderAt("/dashboard", <Route path="/dashboard" element={<Sidebar isOpen={false} setIsOpen={() => {}} />} />);

    expect(screen.getByRole("link", { name: "Analyses" })).toHaveAttribute("href", "/analyses");
    expect(screen.queryByRole("link", { name: "Statistiques" })).not.toBeInTheDocument();
  });
});
