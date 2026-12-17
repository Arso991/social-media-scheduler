import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, waitFor } from "@testing-library/react";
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
