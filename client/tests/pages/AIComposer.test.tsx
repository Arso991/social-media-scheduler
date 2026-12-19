import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AxiosRequestConfig } from "axios";
import { Route, useLocation } from "react-router-dom";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AIComposer from "../../src/pages/AIComposer";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";
import type { ScheduleEntry } from "../../src/utils/networkSchedule";

// Each network's date and image sit in its tab: open it first
const openTab = (dialog: HTMLElement, name: string) =>
  userEvent.click(within(dialog).getByRole("tab", { name: (label) => label.startsWith(name) }));

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: { headers: { common: {} } } },
}));
vi.mock("react-hot-toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() },
}));

// Shows the current address, to check what a refresh would bring back
const Address = () => <output data-testid="address">{useLocation().search}</output>;

const routes = (
  <Route
    path="/ai-composer"
    element={
      <>
        <AIComposer />
        <Address />
      </>
    }
  />
);
const CONNECTED = [
  { _id: "a1", platform: "linkedin", status: "connected" },
  { _id: "a2", platform: "twitter", status: "connected" },
];
const usage = (textUsed: number, imageUsed = 0) => ({
  resetsAt: "2026-12-18T00:00:00.000Z",
  text: { used: textUsed, limit: 20 },
  image: { used: imageUsed, limit: 5 },
});

describe("AI composer quota", () => {
  let textUsed = 3;

  beforeEach(() => {
    logIn();
    textUsed = 3;
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(textUsed, 1) : [],
    }));
    vi.mocked(api.post).mockReset();
  });

  it("shows what is left today, and counts down after a generation", async () => {
    vi.mocked(api.post).mockImplementation(async () => {
      textUsed++;
      return { data: { _id: "g1", content: "Le café est prêt", createdAt: new Date().toISOString() } };
    });
    renderAt("/ai-composer", routes);

    expect(await screen.findByText("17 rédactions IA restantes aujourd'hui sur 20")).toBeInTheDocument();
    expect(screen.getByText("4 images IA restantes sur 5")).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: "Que créons-nous aujourd'hui ?" }), "Café");
    await userEvent.click(screen.getByRole("button", { name: /Générer/ }));

    expect(await screen.findByText("16 rédactions IA restantes aujourd'hui sur 20")).toBeInTheDocument();
  });

  it("disables writing once the quota is used up", async () => {
    textUsed = 20;
    renderAt("/ai-composer", routes);

    expect(await screen.findByText(/Plus de rédaction IA pour aujourd'hui : nouveau quota à/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: /Générer/ })).toBeDisabled());
  });
});

describe("AI composer, once a generation is scheduled", () => {
  const generation = {
    _id: "g1",
    prompt: "Café",
    content: "Texte d'origine de l'IA",
    tone: "Professional",
    createdAt: "2026-12-17T10:00:00.000Z",
  };

  beforeEach(() => {
    logIn();
    vi.mocked(api.post).mockReset();
  });

  it("shows the post as it will be published, and links to it instead of scheduling again", async () => {
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data:
        url === "/api/usage"
          ? usage(0)
          : [
              {
                ...generation,
                posts: [
                  {
                    _id: "p1",
                    content: "Texte relu par moi",
                    platforms: ["linkedin"],
                    status: "scheduled",
                    scheduledFor: "2026-12-18T09:00:00",
                  },
                ],
              },
            ],
    }));
    renderAt("/ai-composer", routes);

    expect(await screen.findByText("Texte relu par moi")).toBeInTheDocument();
    expect(screen.queryByText("Texte d'origine de l'IA")).not.toBeInTheDocument();
    expect(screen.getByText("Programmé")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir dans le calendrier" })).toHaveAttribute(
      "href",
      "/calendar?date=2026-12-18&post=p1",
    );
    expect(screen.queryByRole("button", { name: "Programmer" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Supprimer/ })).not.toBeInTheDocument();
  });

  it("sends the generation with the post it schedules, then marks it scheduled", async () => {
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : url === "/api/accounts" ? CONNECTED : [generation],
    }));
    vi.mocked(api.post).mockResolvedValue({
      data: { _id: "p1", content: generation.content, status: "scheduled", scheduledFor: "2026-12-18T09:00:00" },
    });
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
    const dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    await userEvent.click(within(dialog).getByRole("button", { name: "LinkedIn" }));
    await userEvent.type(within(dialog).getByLabelText("Date"), "2026-12-18");
    await userEvent.type(within(dialog).getByLabelText("Heure"), "09:00");
    await userEvent.click(within(dialog).getByRole("button", { name: "Programmer le post" }));

    expect(await screen.findByRole("link", { name: "Voir dans le calendrier" })).toBeInTheDocument();
    expect(vi.mocked(api.post).mock.calls[0][1]).toMatchObject({ generationId: "g1" });
  });

  it("lists each network's post when each has its own date", async () => {
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data:
        url === "/api/usage"
          ? usage(0)
          : [
              {
                ...generation,
                posts: [
                  { _id: "p1", content: "L", platforms: ["linkedin"], status: "scheduled", scheduledFor: "2026-12-21T09:00:00" },
                  { _id: "p2", content: "F", platforms: ["facebook"], status: "published", scheduledFor: "2026-12-22T12:30:00", publishedAt: "2026-12-22T12:30:00" },
                ],
              },
            ],
    }));
    renderAt("/ai-composer", routes);

    expect(await screen.findByText("Programmée sur 2 réseaux")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: /Voir dans le calendrier/ });
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/calendar?date=2026-12-21&post=p1",
      "/calendar?date=2026-12-22&post=p2",
    ]);
    expect(screen.getByText("Programmé")).toBeInTheDocument();
    expect(screen.getByText("Publié")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Programmer" })).not.toBeInTheDocument();
  });

  it("shows the text that will be published, not the first draft", async () => {
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data:
        url === "/api/usage"
          ? usage(0)
          : [
              {
                ...generation,
                posts: [
                  { _id: "p1", content: "Texte relu", platforms: ["linkedin"], status: "scheduled", scheduledFor: "2026-12-21T09:00:00" },
                  { _id: "p2", content: "Texte relu", platforms: ["facebook"], status: "scheduled", scheduledFor: "2026-12-22T09:00:00" },
                ],
              },
            ],
    }));
    renderAt("/ai-composer", routes);
    expect(await screen.findByText("Texte relu")).toBeInTheDocument();
    expect(screen.queryByText("Texte d'origine de l'IA")).not.toBeInTheDocument();
  });

  it("starts each window with all networks together", async () => {
    const second = { ...generation, _id: "g2", createdAt: "2026-12-16T10:00:00.000Z" };
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : url === "/api/accounts" ? CONNECTED : [generation, second],
    }));
    renderAt("/ai-composer", routes);

    const [first, other] = await screen.findAllByRole("button", { name: "Programmer" });
    await userEvent.click(first);
    let dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    await userEvent.click(within(dialog).getByRole("button", { name: "LinkedIn" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Twitter / X" }));
    await userEvent.click(within(dialog).getByRole("radio", { name: "Une date par réseau" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Fermer" }));

    await userEvent.click(other);
    dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    await userEvent.click(within(dialog).getByRole("button", { name: "LinkedIn" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Twitter / X" }));
    expect(within(dialog).getByRole("radio", { name: "Tous ensemble" })).toBeChecked();
  });

  it("keeps the dates chosen for a generation through a reload, until it is scheduled", async () => {
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : url === "/api/accounts" ? CONNECTED : [generation],
    }));
    vi.mocked(api.post).mockResolvedValue({
      data: [
        { _id: "p1", content: "L", platforms: ["linkedin"], status: "scheduled", scheduledFor: "2026-12-21T09:00:00" },
        { _id: "p2", content: "T", platforms: ["twitter"], status: "scheduled", scheduledFor: "2026-12-21T18:00:00" },
      ],
    });
    const open = async () => {
      await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
      return screen.getByRole("dialog", { name: "Programmer la génération" });
    };

    const first = renderAt("/ai-composer", routes);
    let dialog = await open();
    await userEvent.click(within(dialog).getByRole("button", { name: "LinkedIn" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Twitter / X" }));
    await userEvent.click(within(dialog).getByRole("radio", { name: "Une date par réseau" }));
    await openTab(dialog, "Twitter / X");
    const twitter = within(dialog).getByRole("group", { name: "Quand publier sur Twitter / X ?" });
    await userEvent.type(within(twitter).getByLabelText("Date"), "2026-12-21");
    await userEvent.type(within(twitter).getByLabelText("Heure"), "18:00");
    first.unmount();

    const second = renderAt("/ai-composer", routes);
    dialog = await open();
    await userEvent.click(within(dialog).getByRole("button", { name: "LinkedIn" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Twitter / X" }));
    expect(within(dialog).getByRole("radio", { name: "Une date par réseau" })).toBeChecked();
    await openTab(dialog, "Twitter / X");
    const again = within(dialog).getByRole("group", { name: "Quand publier sur Twitter / X ?" });
    expect(within(again).getByLabelText("Date")).toHaveValue("2026-12-21");
    expect(within(again).getByLabelText("Heure")).toHaveValue("18:00");

    await openTab(dialog, "LinkedIn");
    const linkedin = within(dialog).getByRole("group", { name: "Quand publier sur LinkedIn ?" });
    await userEvent.type(within(linkedin).getByLabelText("Date"), "2026-12-21");
    await userEvent.type(within(linkedin).getByLabelText("Heure"), "09:00");
    await userEvent.click(within(dialog).getByRole("button", { name: "Programmer le post" }));
    expect(await screen.findByText("Programmée sur 2 réseaux")).toBeInTheDocument();
    second.unmount();

    expect(Object.keys(localStorage).filter((k) => k.includes("composer.schedule"))).toEqual([]);
  });

  it("sends one date per network, then lists the posts made", async () => {
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : url === "/api/accounts" ? CONNECTED : [generation],
    }));
    vi.mocked(api.post).mockResolvedValue({
      data: [
        { _id: "p1", content: "L", platforms: ["linkedin"], status: "scheduled", scheduledFor: "2026-12-21T09:00:00" },
        { _id: "p2", content: "T", platforms: ["twitter"], status: "scheduled", scheduledFor: "2026-12-21T18:00:00" },
      ],
    });
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
    const dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    await userEvent.click(within(dialog).getByRole("button", { name: "LinkedIn" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Twitter / X" }));
    await userEvent.click(within(dialog).getByRole("radio", { name: "Une date par réseau" }));
    expect(within(dialog).getByRole("tab", { name: "Twitter / X (date à choisir)" })).toBeInTheDocument();
    for (const name of ["LinkedIn", "Twitter / X"]) {
      await openTab(dialog, name);
      const line = within(dialog).getByRole("group", { name: `Quand publier sur ${name} ?` });
      await userEvent.type(within(line).getByLabelText("Date"), "2026-12-21");
      await userEvent.type(within(line).getByLabelText("Heure"), name === "LinkedIn" ? "09:00" : "18:00");
    }
    await userEvent.click(within(dialog).getByRole("button", { name: "Programmer le post" }));

    expect(await screen.findByText("Programmée sur 2 réseaux")).toBeInTheDocument();
    const body = vi.mocked(api.post).mock.calls[0][1] as { scheduledFor?: string; schedule: ScheduleEntry[] };
    expect(body.scheduledFor).toBeUndefined();
    expect(body.schedule.map((e: ScheduleEntry) => e.platform)).toEqual(["linkedin", "twitter"]);
    expect(new Date(body.schedule[1].scheduledFor).getHours()).toBe(18);
  });
});


describe("AI composer, one version per network", () => {
  const generation = {
    _id: "g1",
    prompt: "Café",
    content: "Version LinkedIn",
    platforms: ["linkedin", "twitter"],
    variants: { linkedin: "Version LinkedIn", twitter: "Version X" },
    tone: "Professional",
    createdAt: "2026-12-17T10:00:00.000Z",
  };

  const mockGets = (generations: unknown[], accounts: unknown[] = CONNECTED) =>
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : url === "/api/accounts" ? accounts : generations,
    }));

  beforeEach(() => {
    logIn();
    vi.mocked(api.post).mockReset();
    vi.mocked(api.patch).mockReset().mockImplementation(async (_url: string, body?: unknown) => ({
      data: { ...generation, ...(body as object) },
    }));
  });

  it("ticks the connected networks and asks a version for each", async () => {
    mockGets([], [
      { _id: "a1", platform: "linkedin", status: "connected" },
      { _id: "a2", platform: "facebook", status: "disconnected" },
    ]);
    vi.mocked(api.post).mockResolvedValue({ data: { ...generation, platforms: ["linkedin"] } });
    renderAt("/ai-composer", routes);

    const networks = screen.getByRole("group", { name: "Une version pour" });
    await waitFor(() =>
      expect(within(networks).getByRole("button", { name: "LinkedIn" })).toHaveAttribute("aria-pressed", "true"),
    );
    // Not connected: not offered
    expect(within(networks).queryByRole("button", { name: "Facebook" })).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: "Que créons-nous aujourd'hui ?" }), "Café");
    await userEvent.click(screen.getByRole("button", { name: /Générer/ }));

    expect(vi.mocked(api.post).mock.calls[0][1]).toMatchObject({ platforms: ["linkedin"] });
  });

  it("offers no network and points to the accounts page when none is connected", async () => {
    mockGets([generation], []);
    renderAt("/ai-composer", routes);

    expect(await screen.findAllByRole("link", { name: "Connecter un réseau" })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Programmer" }));
    const dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    expect(within(dialog).queryByRole("button", { name: "LinkedIn" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Connecter un réseau" })).toHaveAttribute("href", "/accounts");
  });

  it("lets each version be edited before scheduling, and schedules the edited ones", async () => {
    mockGets([generation]);
    vi.mocked(api.post).mockResolvedValue({
      data: { _id: "p1", content: "Version LinkedIn", status: "scheduled", scheduledFor: "2026-12-18T09:00:00" },
    });
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
    const dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    expect(within(dialog).getByRole("button", { name: "LinkedIn" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(within(dialog).getByRole("tab", { name: /Twitter \/ X/ }));
    const box = within(dialog).getByRole("textbox", { name: "Texte pour Twitter / X" });
    await userEvent.clear(box);
    await userEvent.type(box, "Retouché");
    await userEvent.type(within(dialog).getByLabelText("Date"), "2026-12-18");
    await userEvent.type(within(dialog).getByLabelText("Heure"), "09:00");
    await userEvent.click(within(dialog).getByRole("button", { name: "Programmer le post" }));

    await screen.findByRole("link", { name: "Voir dans le calendrier" });
    expect(vi.mocked(api.post).mock.calls[0][1]).toMatchObject({
      content: "Version LinkedIn",
      platforms: ["linkedin", "twitter"],
      variants: { linkedin: "Version LinkedIn", twitter: "Retouché" },
    });
  });

  it("keeps the edits of a generation when its window is closed", async () => {
    mockGets([generation]);
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
    let dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Texte pour LinkedIn" }), " !");
    await userEvent.click(within(dialog).getByRole("button", { name: "Fermer" }));

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("/api/posts/generations/g1", {
        content: "Version LinkedIn",
        variants: { linkedin: "Version LinkedIn !", twitter: "Version X" },
      }),
    );

    await userEvent.click(screen.getByRole("button", { name: "Programmer" }));
    dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    expect(within(dialog).getByRole("textbox", { name: "Texte pour LinkedIn" })).toHaveValue("Version LinkedIn !");
  });

  it("keeps the edits when the page is left with the window open", async () => {
    mockGets([generation]);
    const { unmount } = renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
    const dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Texte pour LinkedIn" }), " !");
    unmount();

    expect(api.patch).toHaveBeenCalledWith("/api/posts/generations/g1", {
      content: "Version LinkedIn",
      variants: { linkedin: "Version LinkedIn !", twitter: "Version X" },
    });
  });

  it("saves nothing when the window is closed unchanged", async () => {
    mockGets([generation]);
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));

    expect(api.patch).not.toHaveBeenCalled();
  });
});

describe("AI composer, from a post that worked", () => {
  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : [],
    }));
  });

  it("starts from the idea and tone given in the address", async () => {
    renderAt("/ai-composer?idea=Encore%20du%20caf%C3%A9&tone=creative", routes);

    expect(screen.getByRole("textbox", { name: "Que créons-nous aujourd'hui ?" })).toHaveValue("Encore du café");
    expect(screen.getByRole("button", { name: "Créatif" })).toHaveAttribute("aria-pressed", "true");
  });

  it("forgets the idea from the address once used, so a refresh starts blank", async () => {
    renderAt("/ai-composer?idea=Encore%20du%20caf%C3%A9&tone=creative", routes);

    await waitFor(() => expect(screen.getByTestId("address").textContent).toBe(""));
    expect(screen.getByRole("textbox", { name: "Que créons-nous aujourd'hui ?" })).toHaveValue("Encore du café");
  });
});

describe("AI composer, deleting a generation", () => {
  const generation = {
    _id: "g1",
    prompt: "Café",
    content: "Un texte que je ne garde pas",
    tone: "Professional",
    createdAt: "2026-12-17T10:00:00.000Z",
  };

  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : url === "/api/accounts" ? CONNECTED : [generation],
    }));
    vi.mocked(api.delete).mockReset().mockResolvedValue({ data: null });
  });

  it("deletes a generation never scheduled, after confirmation", async () => {
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Supprimer cette rédaction" }));
    const dialog = screen.getByRole("alertdialog", { name: "Supprimer cette rédaction ?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Supprimer" }));

    expect(api.delete).toHaveBeenCalledWith("/api/posts/generations/g1");
    await waitFor(() => expect(screen.queryByText("Un texte que je ne garde pas")).not.toBeInTheDocument());
  });

  it("keeps it when the confirmation is cancelled", async () => {
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Supprimer cette rédaction" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Annuler" }));

    expect(api.delete).not.toHaveBeenCalled();
    expect(screen.getByText("Un texte que je ne garde pas")).toBeInTheDocument();
  });
});

describe("AI composer, the image of a generation", () => {
  const image = "https://res.cloudinary.com/c/image/upload/v1/social-scheduler/a.jpg";
  const generation = {
    _id: "g1",
    prompt: "Café",
    content: "Texte",
    mediaUrl: image,
    mediaType: "image",
    tone: "Professional",
    createdAt: "2026-12-17T10:00:00.000Z",
  };

  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : url === "/api/accounts" ? CONNECTED : [generation],
    }));
    vi.mocked(api.patch).mockReset().mockImplementation(async (_url: string, body?: unknown) => ({
      data: { ...generation, ...(body as object), mediaUrl: undefined, mediaType: undefined },
    }));
  });

  it("is saved as soon as it changes, without scheduling", async () => {
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
    await userEvent.click(screen.getByRole("button", { name: "Retirer" }));

    expect(api.patch).toHaveBeenCalledWith("/api/posts/generations/g1", { mediaUrl: null });
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("img", { name: "Image générée" })).not.toBeInTheDocument();
  });

  it("keeps an image imported for one network, and sends it when scheduling", async () => {
    const own = "https://res.cloudinary.com/c/image/upload/v1/social-scheduler/x.jpg";
    vi.mocked(api.post).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/images/upload" ? { mediaUrl: own, mediaType: "image" } : [],
    }));
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
    const dialog = screen.getByRole("dialog", { name: "Programmer la génération" });
    await userEvent.click(within(dialog).getByRole("button", { name: "LinkedIn" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Twitter / X" }));
    await openTab(dialog, "Twitter / X");
    await userEvent.upload(
      within(dialog).getByLabelText("Changer l'image pour Twitter / X"),
      new File(["png"], "x.png", { type: "image/png" }),
    );
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("/api/posts/generations/g1", { mediaByPlatform: { twitter: own } }),
    );

    await userEvent.type(within(dialog).getByLabelText("Date"), "2026-12-21");
    await userEvent.type(within(dialog).getByLabelText("Heure"), "09:00");
    await userEvent.click(within(dialog).getByRole("button", { name: "Programmer le post" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/posts", expect.anything()));
    const body = vi.mocked(api.post).mock.calls.find(([url]) => url === "/api/posts")![1] as { schedule: ScheduleEntry[] };
    expect(body.schedule).toEqual([
      { platform: "linkedin", scheduledFor: expect.any(String) },
      { platform: "twitter", scheduledFor: expect.any(String), mediaUrl: own },
    ]);
  });

  it("opens in large from the history", async () => {
    renderAt("/ai-composer", routes);

    await userEvent.click(await screen.findByRole("button", { name: "Agrandir l'image" }));

    expect(screen.getByRole("dialog", { name: "Aperçu de l'image" })).toBeInTheDocument();
  });
});

describe("AI composer, through a reload", () => {
  const generation = { _id: "g1", prompt: "Café", content: "Texte d'origine", tone: "Professional", createdAt: "2026-12-17T10:00:00.000Z" };

  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : url === "/api/accounts" ? CONNECTED : [generation],
    }));
    vi.mocked(api.patch).mockReset().mockImplementation(async (_url: string, body?: unknown) => ({
      data: { ...generation, ...(body as object) },
    }));
  });

  it("gives back the idea typed before the reload", async () => {
    const first = renderAt("/ai-composer", routes);
    await userEvent.type(screen.getByRole("textbox", { name: "Que créons-nous aujourd'hui ?" }), "Mon idée");
    first.unmount();

    renderAt("/ai-composer", routes);
    expect(screen.getByRole("textbox", { name: "Que créons-nous aujourd'hui ?" })).toHaveValue("Mon idée");
  });

  it("saves the edits of a generation while typing, without closing the window", async () => {
    renderAt("/ai-composer", routes);
    await userEvent.click(await screen.findByRole("button", { name: "Programmer" }));
    const text = screen.getByDisplayValue("Texte d'origine");
    await userEvent.type(text, " relu");

    await waitFor(
      () => expect(api.patch).toHaveBeenCalledWith("/api/posts/generations/g1", { content: "Texte d'origine relu", variants: {} }),
      { timeout: 3000 },
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("AI composer, a long history", () => {
  const page = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({
      _id: `g${from + i}`, prompt: "p", content: `Rédaction ${from + i}`, tone: "Professional", createdAt: "2026-12-17T10:00:00.000Z",
    }));

  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string, config?: AxiosRequestConfig) => {
      if (url === "/api/usage") return { data: usage(0) };
      if (url === "/api/accounts") return { data: CONNECTED };
      return {
        data: config?.params?.before ? page(12, 3) : page(0, 12),
        headers: { "x-total-count": "15" },
      };
    });
  });

  it("shows the total, then the next page on demand, until there is no more", async () => {
    renderAt("/ai-composer", routes);

    expect(await screen.findByText("Rédaction 11")).toBeInTheDocument();
    expect(screen.getByText("15 au total")).toBeInTheDocument();
    expect(screen.queryByText("Rédaction 12")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Afficher plus" }));

    expect(await screen.findByText("Rédaction 14")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/api/posts/generations", { params: { limit: 12, before: "g11" } });
    expect(screen.queryByRole("button", { name: "Afficher plus" })).not.toBeInTheDocument();
  });
});
