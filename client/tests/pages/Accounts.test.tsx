import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "react-hot-toast";
import Accounts from "../../src/pages/Accounts";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), delete: vi.fn(), defaults: { headers: { common: {} } } },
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
