import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Campaigns from "../../src/pages/Campaigns";
import CampaignDetail from "../../src/pages/CampaignDetail";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";
import { toast } from "react-hot-toast";

vi.mock("react-hot-toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() },
}));

vi.mock("../../src/api/axios", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    defaults: { headers: { common: {} } },
  },
}));

// "Today" is Wednesday 16 December 2026: the form starts tomorrow
const NOW = new Date(2026, 11, 16, 10, 0);
const local = (day: number, hour = 9) => new Date(2026, 11, day, hour, 0).toISOString();

const campaign = {
  _id: "c1",
  title: "Lancement boutique wax",
  topic: "Lancement de ma boutique de wax",
  platforms: ["linkedin"],
  startDate: local(17),
  endDate: local(21),
  createdAt: local(16),
};
const draft = (id: string, day: number, phase: string, content: string) => ({
  _id: id,
  content,
  platforms: ["linkedin"],
  status: "draft",
  scheduledFor: local(day),
  createdAt: local(16),
  campaign: "c1",
  campaignPhase: phase,
});

const routes = (
  <>
    <Route path="/campaigns" element={<Campaigns />} />
    <Route path="/campaigns/:id" element={<CampaignDetail />} />
  </>
);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  logIn();
  for (const fn of [api.get, api.post, api.patch, api.delete]) vi.mocked(fn).mockReset();
});
afterEach(() => vi.useRealTimers());

describe("Campaigns page", () => {
  beforeEach(() => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({
      data:
        url === "/api/campaigns"
          ? [{ ...campaign, counts: { draft: 2, published: 1 } }]
          : url === "/api/accounts"
            ? [{ _id: "a1", platform: "linkedin", status: "connected" }]
            : { campaign, posts: [draft("p1", 17, "teasing", "Bientôt…")] },
    }));
  });

  it("lists the campaigns with their progress", async () => {
    renderAt("/campaigns", routes);
    const link = await screen.findByRole("link", { name: /Lancement boutique wax/ });
    expect(link).toHaveAttribute("href", "/campaigns/c1");
    expect(within(link).getByText("2 · Brouillon")).toBeInTheDocument();
    expect(within(link).getByText("1 · Publié")).toBeInTheDocument();
  });

  it("previews the schedule and sends one slot per post", async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { campaign, posts: [{}, {}, {}, {}, {}, {}] } });
    renderAt("/campaigns", routes);

    // Defaults: 2 weeks, 3 posts a week, from tomorrow at 09:00
    expect(screen.getByText("6 posts, du 17 décembre au 28 décembre")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Thème de la campagne"), "Lancement de ma boutique de wax");
    await userEvent.click(await screen.findByRole("button", { name: "LinkedIn" }));
    await userEvent.click(screen.getByRole("button", { name: /Générer le plan/ }));

    await waitFor(() => expect(screen.getByText("Lancement de ma boutique de wax")).toBeInTheDocument());
    expect(api.post).toHaveBeenCalledWith("/api/campaigns", {
      topic: "Lancement de ma boutique de wax",
      tone: "professional",
      platforms: ["linkedin"],
      slots: [local(17), local(19), local(21), local(24), local(26), local(28)],
    });
  });

  it("gives each network its own day and hour when asked", async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({
      data:
        url === "/api/accounts"
          ? [
              { _id: "a1", platform: "linkedin", status: "connected" },
              { _id: "a2", platform: "instagram", status: "connected" },
            ]
          : [],
    }));
    vi.mocked(api.post).mockResolvedValue({ data: { campaign, posts: [] } });
    renderAt("/campaigns", routes);

    await userEvent.type(screen.getByLabelText("Thème de la campagne"), "Wax");
    await userEvent.click(await screen.findByRole("button", { name: "LinkedIn" }));
    expect(screen.queryByLabelText("Une heure par réseau")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Instagram" }));
    await userEvent.click(screen.getByLabelText("Une heure par réseau"));

    expect(screen.getByLabelText("Heure pour LinkedIn")).toHaveValue("09:00");
    await userEvent.selectOptions(screen.getByLabelText("Jour pour Instagram"), "1");
    fireEvent.change(screen.getByLabelText("Heure pour Instagram"), { target: { value: "18:00" } });
    expect(screen.getByText("12 posts (6 créneaux sur 2 réseaux), du 17 décembre au 29 décembre")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Générer le plan/ }));

    await waitFor(() => expect(api.post).toHaveBeenCalled());
    const { slots } = vi.mocked(api.post).mock.calls[0][1] as { slots: Record<string, string>[] };
    expect(slots).toHaveLength(6);
    expect(slots[0]).toEqual({ linkedin: local(17), instagram: local(18, 18) });
  });

  it("gives back the theme typed before a reload, and forgets it once the campaign is made", async () => {
    const first = renderAt("/campaigns", routes);
    await userEvent.type(screen.getByLabelText("Thème de la campagne"), "Soldes d'hiver");
    first.unmount();

    const again = renderAt("/campaigns", routes);
    expect(screen.getByLabelText("Thème de la campagne")).toHaveValue("Soldes d'hiver");

    vi.mocked(api.post).mockResolvedValue({ data: { campaign, posts: [{}] } });
    await userEvent.click(await screen.findByRole("button", { name: "LinkedIn" }));
    await userEvent.click(screen.getByRole("button", { name: /Générer le plan/ }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    again.unmount();

    renderAt("/campaigns", routes);
    expect(screen.getByLabelText("Thème de la campagne")).toHaveValue("");
  });

  it("does not send without a network", async () => {
    renderAt("/campaigns", routes);
    await userEvent.type(screen.getByLabelText("Thème de la campagne"), "Soldes");
    await userEvent.click(screen.getByRole("button", { name: /Générer le plan/ }));
    expect(api.post).not.toHaveBeenCalled();
  });

  it("blocks a campaign over 30 posts", async () => {
    renderAt("/campaigns", routes);
    await userEvent.selectOptions(screen.getByLabelText("Durée"), "8");
    await userEvent.selectOptions(screen.getByLabelText("Rythme"), "7");

    expect(screen.getByText(/56 posts : c'est plus que les 30 autorisés/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Générer le plan/ })).toBeDisabled();
  });
});

describe("Campaign detail", () => {
  const posts = [draft("p1", 17, "teasing", "Bientôt…"), draft("p2", 19, "cta", "Venez !")];

  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({ data: { campaign, posts } });
  });

  it("shows the plan in order, with each post's phase", async () => {
    renderAt("/campaigns/c1", routes);

    expect(await screen.findByRole("heading", { name: "Lancement boutique wax" })).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(within(items[0]).getByText("Teasing")).toBeInTheDocument();
    expect(within(items[0]).getByText("Bientôt…")).toBeInTheDocument();
    expect(within(items[1]).getByText("Appel à l'action")).toBeInTheDocument();
  });

  it("schedules the drafts and reloads", async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { scheduled: 2, skipped: 0 } });
    renderAt("/campaigns/c1", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Valider et programmer les 2 brouillons" }));
    expect(api.post).not.toHaveBeenCalledWith("/api/campaigns/c1/schedule");
    const confirmDialog = screen.getByRole("alertdialog", { name: "Programmer 2 posts ?" });
    await userEvent.click(within(confirmDialog).getByRole("button", { name: "Programmer" }));

    expect(api.post).toHaveBeenCalledWith("/api/campaigns/c1/schedule");
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  });

  it("says which Instagram drafts still need an image", async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { scheduled: 1, skipped: 0, needImage: 1 } });
    renderAt("/campaigns/c1", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Valider et programmer les 2 brouillons" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Programmer" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "1 brouillon prévu pour Instagram n'a pas d'image : ajoutez-en une puis validez à nouveau",
      ),
    );
  });

  it("deletes the campaign after confirmation", async () => {
    vi.mocked(api.delete).mockResolvedValue({ status: 204 });
    vi.mocked(api.get).mockImplementation(async (url: string) => ({
      data: url === "/api/campaigns" ? [] : { campaign, posts },
    }));
    renderAt("/campaigns/c1", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Supprimer la campagne" }));
    expect(api.delete).not.toHaveBeenCalled();
    const confirmDialog = screen.getByRole("alertdialog");
    expect(confirmDialog).toHaveTextContent("Les posts déjà publiés restent en ligne");
    await userEvent.click(within(confirmDialog).getByRole("button", { name: "Supprimer" }));

    expect(api.delete).toHaveBeenCalledWith("/api/campaigns/c1");
    expect(await screen.findByText("Aucune campagne pour l'instant.")).toBeInTheDocument();
  });
});
