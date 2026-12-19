import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Welcome from "../../src/pages/Welcome";
import Layout from "../../src/components/Layout";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), defaults: { headers: { common: {} } } },
}));
vi.mock("react-hot-toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const routes = (
  <>
    <Route path="/welcome" element={<Welcome />} />
    <Route element={<Layout />}>
      <Route path="/dashboard" element={<p>Tableau</p>} />
      <Route path="/calendar" element={<p>Calendrier</p>} />
      <Route path="/accounts" element={<p>Comptes</p>} />
    </Route>
  </>
);

// What the server sends back: the whole user, still in onboarding unless the body ends it
const awa = { _id: "u1", name: "Awa Diallo", email: "awa@example.com", onboardingDone: false };
let accounts: object[] = [];

beforeEach(() => {
  accounts = [];
  vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
    data:
      url === "/api/accounts"
        ? accounts
        : url === "/api/usage"
          ? { resetsAt: "2026-12-18T00:00:00.000Z", text: { used: 0, limit: 20 }, image: { used: 0, limit: 5 } }
          : {},
  }));
  vi.mocked(api.post).mockReset();
  vi.mocked(api.patch).mockReset().mockImplementation(async (_url: string, body?: unknown) => ({
    data: { ...awa, ...(body as object) },
  }));
});

describe("Onboarding", () => {
  it("sends a new account to onboarding, but leaves /accounts open", async () => {
    logIn({ onboardingDone: false });
    renderAt("/dashboard", routes);
    expect(await screen.findByRole("heading", { name: /Bienvenue Awa/ })).toBeInTheDocument();
  });

  it("lets a network bring the user back to /accounts, with a way back", () => {
    logIn({ onboardingDone: false });
    renderAt("/accounts", routes);
    expect(screen.getByText("Comptes", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Terminez votre prise en main/ })).toHaveAttribute(
      "href",
      "/welcome?step=3",
    );
  });

  it("never shows onboarding to older accounts", () => {
    logIn();
    renderAt("/welcome", routes);
    expect(screen.getByText("Tableau")).toBeInTheDocument();
  });

  it("saves the business, then offers the networks", async () => {
    logIn({ onboardingDone: false });
    renderAt("/welcome", routes);

    await userEvent.click(screen.getByRole("button", { name: "Restauration" }));
    await userEvent.type(screen.getByLabelText("Votre activité en une phrase"), "Maquis à Abidjan");
    await userEvent.click(screen.getByRole("button", { name: "Continuer" }));

    expect(api.patch).toHaveBeenCalledWith("/api/auth/me", {
      business: { sector: "food", description: "Maquis à Abidjan" },
    });
    expect(await screen.findByRole("heading", { name: "Connectez un réseau social" })).toBeInTheDocument();
  });

  it("lets the user write their own sector when none fits", async () => {
    logIn({ onboardingDone: false });
    renderAt("/welcome", routes);

    expect(screen.queryByLabelText("Votre secteur")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Autre…" }));
    await userEvent.type(screen.getByLabelText("Votre secteur"), "Coaching sportif");
    await userEvent.click(screen.getByRole("button", { name: "Continuer" }));

    expect(api.patch).toHaveBeenCalledWith("/api/auth/me", {
      business: { sector: "other", customSector: "Coaching sportif" },
    });
  });

    it("writes and schedules a first post on the connected network, then finishes", async () => {
    accounts = [{ _id: "a1", platform: "linkedin", handle: "Awa", status: "connected" }];
    vi.mocked(api.post).mockImplementation(async (url: string) => ({
      data: url === "/api/posts/generate" ? { content: "Bienvenue chez nous !", imageKeywords: "shop" } : {},
    }));
    logIn({ onboardingDone: false, business: { sector: "food" } });
    renderAt("/welcome?step=3", routes);

    await userEvent.click(screen.getByRole("button", { name: "Rédiger avec Calenpost" }));
    expect(api.post).toHaveBeenCalledWith("/api/posts/generate", {
      prompt: "Présente mon activité à mes futurs clients",
      tone: "professional",
      generateImage: false,
    });
    expect(await screen.findByDisplayValue("Bienvenue chez nous !")).toBeInTheDocument();

    await userEvent.click(await screen.findByRole("button", { name: /Programmer pour le/ }));

    expect(api.post).toHaveBeenCalledWith(
      "/api/posts",
      expect.objectContaining({ content: "Bienvenue chez nous !", platforms: ["linkedin"], status: "scheduled" }),
    );
    const sent = vi.mocked(api.post).mock.calls[1][1] as { scheduledFor: string };
    expect(new Date(sent.scheduledFor).getHours()).toBe(9);
    expect(new Date(sent.scheduledFor).getTime()).toBeGreaterThan(Date.now());
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/api/auth/me", { onboardingDone: true }));
    expect(await screen.findByText("Calendrier")).toBeInTheDocument();
  });

  it("keeps the first post written through a reload, and forgets it once onboarding is over", async () => {
    accounts = [{ _id: "a1", platform: "linkedin", handle: "Awa", status: "connected" }];
    vi.mocked(api.post).mockImplementation(async (url: string) => ({
      data: url === "/api/posts/generate" ? { _id: "g1", content: "Bienvenue chez nous !" } : {},
    }));
    logIn({ onboardingDone: false, business: { sector: "food" } });
    const first = renderAt("/welcome?step=3", routes);
    await userEvent.click(screen.getByRole("button", { name: "Rédiger avec Calenpost" }));
    await screen.findByDisplayValue("Bienvenue chez nous !");
    first.unmount();

    renderAt("/welcome?step=3", routes);
    expect(await screen.findByDisplayValue("Bienvenue chez nous !")).toBeInTheDocument();

    await userEvent.click(await screen.findByRole("button", { name: /Programmer pour le/ }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/api/auth/me", { onboardingDone: true }));
    await waitFor(() =>
      expect(Object.keys(localStorage).filter((k) => k.startsWith("calenpost:draft:"))).toEqual([]),
    );
  });

  it("offers only the connected networks for the first post", async () => {
    accounts = [
      { _id: "a1", platform: "linkedin", handle: "Awa", status: "connected" },
      { _id: "a2", platform: "facebook", handle: "Awa", status: "disconnected" },
    ];
    vi.mocked(api.post).mockImplementation(async (url: string) => ({
      data: url === "/api/posts/generate" ? { content: "Bonjour" } : {},
    }));
    logIn({ onboardingDone: false });
    renderAt("/welcome?step=3", routes);

    await userEvent.click(screen.getByRole("button", { name: "Rédiger avec Calenpost" }));
    const networks = await screen.findByRole("group", { name: "Réseaux" });

    expect(within(networks).getByRole("button", { name: /LinkedIn/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(networks).queryByRole("button", { name: /Facebook/ })).not.toBeInTheDocument();
  });

  it("sends back to the networks step when none is connected", async () => {
    vi.mocked(api.post).mockImplementation(async (url: string) => ({
      data: url === "/api/posts/generate" ? { content: "Bonjour" } : {},
    }));
    logIn({ onboardingDone: false });
    renderAt("/welcome?step=3", routes);

    await userEvent.click(screen.getByRole("button", { name: "Rédiger avec Calenpost" }));
    await screen.findByDisplayValue("Bonjour");

    expect(screen.queryByRole("button", { name: /Facebook/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Garder en brouillon" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Connecter un réseau" }));
    expect(await screen.findByRole("heading", { name: /réseau/i })).toBeInTheDocument();
  });

  it("can be skipped entirely, for good", async () => {
    logIn({ onboardingDone: false });
    renderAt("/welcome", routes);

    await userEvent.click(screen.getByRole("button", { name: "Passer, je découvrirai seul" }));

    expect(api.patch).toHaveBeenCalledWith("/api/auth/me", { onboardingDone: true });
    expect(await screen.findByText("Tableau")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("user")!).onboardingDone).toBe(true);
  });
});
