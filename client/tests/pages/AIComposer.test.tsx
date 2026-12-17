import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AIComposer from "../../src/pages/AIComposer";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), defaults: { headers: { common: {} } } },
}));
vi.mock("react-hot-toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() },
}));

const routes = <Route path="/ai-composer" element={<AIComposer />} />;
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
                post: {
                  _id: "p1",
                  content: "Texte relu par moi",
                  status: "scheduled",
                  scheduledFor: "2026-12-18T09:00:00",
                },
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
  });

  it("sends the generation with the post it schedules, then marks it scheduled", async () => {
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/usage" ? usage(0) : [generation],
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
});

