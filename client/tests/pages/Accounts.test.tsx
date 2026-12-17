import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "react-hot-toast";
import Accounts from "../../src/pages/Accounts";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), defaults: { headers: { common: {} } } },
}));
vi.mock("react-hot-toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() },
}));

const get = vi.mocked(api.get);
const routes = <Route path="/accounts" element={<Accounts />} />;

describe("Accounts page, back from connecting a network", () => {
  beforeEach(() => {
    logIn();
    get.mockReset().mockResolvedValue({ data: [] });
  });

  it("does not sync Zernio after a direct LinkedIn connection", async () => {
    renderAt("/accounts?connected=linkedin&username=Awa&sync=false", routes);

    await waitFor(() => expect(get).toHaveBeenCalledWith("/api/accounts"));
    expect(get).not.toHaveBeenCalledWith("/api/oauth/sync");
    expect(toast.success).toHaveBeenCalledWith("LinkedIn connecté (Awa) !");
  });

  it("syncs Zernio after a connection made through Zernio", async () => {
    renderAt("/accounts?connected=facebook", routes);

    await waitFor(() => expect(get).toHaveBeenCalledWith("/api/oauth/sync"));
  });

  it("shows the error LinkedIn or Zernio sent back", async () => {
    renderAt("/accounts?error=Acc%C3%A8s%20refus%C3%A9", routes);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Accès refusé")),
    );
  });
});

describe("Accounts page, back from Facebook with several Pages", () => {
  beforeEach(() => {
    logIn();
    get.mockReset().mockImplementation(async (url: string) => ({
      data:
        url === "/api/oauth/facebook/pages/pend-1"
          ? [
              { id: "page-a", name: "Boutique Awa" },
              { id: "page-b", name: "Atelier Awa" },
            ]
          : [],
    }));
    vi.mocked(api.post).mockReset().mockResolvedValue({
      data: { _id: "acc-1", platform: "facebook", handle: "Atelier Awa", status: "connected" },
    });
    vi.mocked(toast.success).mockReset();
    vi.mocked(toast.error).mockReset();
  });

  it("lets the user choose the Page Calenpost publishes on", async () => {
    renderAt("/accounts?facebookPages=pend-1", routes);

    const dialog = await screen.findByRole("dialog", { name: "Choisir une Page Facebook" });
    await userEvent.click(await within(dialog).findByRole("button", { name: "Atelier Awa" }));

    expect(api.post).toHaveBeenCalledWith("/api/oauth/facebook/pages/pend-1", { pageId: "page-b" });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Facebook connecté (Atelier Awa) !"));
    expect(screen.queryByRole("dialog", { name: "Choisir une Page Facebook" })).not.toBeInTheDocument();
    expect(get).not.toHaveBeenCalledWith("/api/oauth/sync");
  });

  it("says when the choice has expired", async () => {
    get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/oauth/facebook/pages/")) {
        throw { response: { data: { message: "Ce choix de Page a expiré. Reconnectez Facebook." } } };
      }
      return { data: [] };
    });
    renderAt("/accounts?facebookPages=old", routes);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Ce choix de Page a expiré. Reconnectez Facebook."),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Choisir une Page Facebook" })).not.toBeInTheDocument(),
    );
  });
});

describe("Accounts page, disconnecting a network", () => {
  const account = {
    _id: "a1",
    platform: "linkedin",
    handle: "Awa Diallo",
    status: "connected",
  };

  beforeEach(() => {
    logIn();
    get.mockReset().mockResolvedValue({ data: [account] });
    vi.mocked(api.delete).mockReset().mockResolvedValue({ status: 200 });
  });

  it("does nothing when the confirmation is cancelled", async () => {
    renderAt("/accounts", routes);
    await userEvent.click(await screen.findByRole("button", { name: "Déconnecter le compte" }));

    const dialog = screen.getByRole("alertdialog", { name: "Déconnecter Awa Diallo ?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Annuler" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("disconnects the account once confirmed", async () => {
    renderAt("/accounts", routes);
    await userEvent.click(await screen.findByRole("button", { name: "Déconnecter le compte" }));

    const dialog = screen.getByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Déconnecter" }));

    expect(api.delete).toHaveBeenCalledWith("/api/accounts/a1");
  });
});
