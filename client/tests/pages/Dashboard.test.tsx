import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, within } from "@testing-library/react";
import Dashboard from "../../src/pages/Dashboard";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), defaults: { headers: { common: {} } } },
}));

const responses: Record<string, unknown> = {
  "/api/posts": [
    { _id: "a", status: "scheduled", content: "Plus tard", scheduledFor: "2026-12-20T09:00:00Z", platforms: ["linkedin"] },
    { _id: "b", status: "scheduled", content: "Bientôt", scheduledFor: "2026-12-18T09:00:00Z", platforms: ["facebook"] },
    { _id: "c", status: "published", content: "Déjà en ligne", scheduledFor: "2026-12-10T09:00:00Z" },
  ],
  "/api/accounts": [{ status: "connected" }, { status: "disconnected" }],
  "/api/activities": [
    { actionType: "POST_PUBLISHED", description: "Publié sur linkedin", createdAt: "2026-12-16T09:30:00Z" },
    { actionType: "POST_FAILED", description: "Échec de la publication", createdAt: "2026-12-16T10:00:00Z" },
  ],
};

describe("Dashboard", () => {
  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: responses[url] }));
  });

  it("greets the user and counts posts and connected accounts", async () => {
    renderAt("/dashboard", <Route path="/dashboard" element={<Dashboard />} />);

    expect(screen.getByRole("heading", { name: /Bonjour Awa/ })).toBeInTheDocument();
    const scheduled = (await screen.findByText("Posts programmés")).parentElement!;
    expect(scheduled).toHaveTextContent("2");
    expect(screen.getByText("Posts publiés").parentElement).toHaveTextContent("1");
    expect(screen.getByText("Comptes connectés").parentElement).toHaveTextContent("1");
  });

  it("marks failed publications apart from published ones", async () => {
    renderAt("/dashboard", <Route path="/dashboard" element={<Dashboard />} />);

    expect(await screen.findByText("Échec")).toBeInTheDocument();
    expect(screen.getByText("Publié")).toBeInTheDocument();
    expect(screen.getByText("2 événements")).toBeInTheDocument();
  });

  it("lists the next scheduled posts, soonest first", async () => {
    renderAt("/dashboard", <Route path="/dashboard" element={<Dashboard />} />);

    const section = (await screen.findByRole("heading", { name: "Prochaines publications" })).closest("section")!;
    const items = await within(section).findAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining("Bientôt"),
      expect.stringContaining("Plus tard"),
    ]);
    expect(within(section).queryByText("Déjà en ligne")).not.toBeInTheDocument();
  });

  it("links each figure to the page where you act on it", async () => {
    renderAt("/dashboard", <Route path="/dashboard" element={<Dashboard />} />);

    expect((await screen.findByText("Posts programmés")).closest("a")).toHaveAttribute("href", "/calendar");
    expect(screen.getByText("Comptes connectés").closest("a")).toHaveAttribute("href", "/accounts");
  });
});
