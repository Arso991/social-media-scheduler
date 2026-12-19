import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, waitFor } from "@testing-library/react";
import { toast } from "react-hot-toast";
import userEvent from "@testing-library/user-event";
import Settings from "../../src/pages/Settings";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: { delete: vi.fn(), patch: vi.fn(), defaults: { headers: { common: {} } } },
}));

vi.mock("react-hot-toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const routes = (
  <>
    <Route path="/settings" element={<Settings />} />
    <Route path="/" element={<p>Accueil</p>} />
  </>
);

const openModal = async () => {
  renderAt("/settings", routes);
  await userEvent.click(screen.getByRole("button", { name: "Supprimer mon compte" }));
  return screen.getByRole("dialog");
};

describe("Settings page", () => {
  beforeEach(() => {
    logIn();
    vi.mocked(api.delete).mockReset();
  });

  it("shows the signed-in user's profile", () => {
    renderAt("/settings", routes);
    expect(screen.getByText("awa@example.com")).toBeInTheDocument();
  });

  it("asks for the password before deleting", async () => {
    await openModal();
    expect(screen.getByRole("button", { name: "Supprimer définitivement" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("deletes the account, logs out and goes home", async () => {
    vi.mocked(api.delete).mockResolvedValue({ status: 204 });
    await openModal();

    await userEvent.type(screen.getByLabelText("Confirmez avec votre mot de passe"), "secret123");
    await userEvent.click(screen.getByRole("button", { name: "Supprimer définitivement" }));

    await waitFor(() => expect(screen.getByText("Accueil")).toBeInTheDocument());
    expect(api.delete).toHaveBeenCalledWith("/api/auth/me", { data: { password: "secret123" } });
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
  });

  it("stays signed in when the password is wrong", async () => {
    vi.mocked(api.delete).mockRejectedValue({
      response: { data: { message: "Mot de passe incorrect" } },
    });
    await openModal();

    await userEvent.type(screen.getByLabelText("Confirmez avec votre mot de passe"), "faux");
    await userEvent.click(screen.getByRole("button", { name: "Supprimer définitivement" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Supprimer définitivement" })).toBeEnabled(),
    );
    expect(localStorage.getItem("token")).toBe("test-token");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("Settings page, business", () => {
  it("saves the sector and description the AI writes from", async () => {
    logIn({ business: { sector: "food", description: "Maquis" } });
    vi.mocked(api.patch).mockResolvedValue({
      data: { _id: "u1", name: "Awa", email: "awa@example.com", business: { sector: "fashion", description: "Maquis" } },
    });
    renderAt("/settings", routes);

    expect(screen.getByRole("button", { name: "Restauration" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Mode et textile" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(api.patch).toHaveBeenCalledWith("/api/auth/me", {
      business: { sector: "fashion", description: "Maquis" },
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Activité enregistrée"));
    expect(JSON.parse(localStorage.getItem("user")!).business.sector).toBe("fashion");
  });
});

describe("Settings, the business through a reload", () => {
  beforeEach(() => {
    logIn({ business: { sector: "tech", description: "Sites web" } });
    vi.mocked(api.patch).mockReset();
  });

  it("gives back the description typed before the reload, and forgets it once saved", async () => {
    const first = renderAt("/settings", routes);
    await userEvent.type(screen.getByLabelText("Votre activité en une phrase"), " pour PME");
    first.unmount();

    const again = renderAt("/settings", routes);
    expect(screen.getByLabelText("Votre activité en une phrase")).toHaveValue("Sites web pour PME");

    vi.mocked(api.patch).mockResolvedValue({
      data: { _id: "u1", name: "Awa", email: "awa@example.com", business: { sector: "tech", description: "Sites web pour PME" } },
    });
    await userEvent.click(screen.getAllByRole("button", { name: "Enregistrer" })[0]);
    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    again.unmount();

    expect(Object.keys(localStorage).filter((k) => k.startsWith("calenpost:draft:"))).toEqual([]);
  });
});
