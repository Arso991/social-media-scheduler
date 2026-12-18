import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen } from "@testing-library/react";
import SectorNewsCard from "../../../src/components/veille/SectorNewsCard";
import api from "../../../src/api/axios";
import { logIn, renderAt } from "../../render";

vi.mock("../../../src/api/axios", () => ({
  default: { get: vi.fn(), defaults: { headers: { common: {} } } },
}));

const READY = {
  status: "ready", week: "2026-12-14T00:00:00.000Z", webMissing: false, summary: "Le café filtre revient en force.",
  tips: ["Posez une question en fin de post"], webItems: [], ideas: ["a", "b", "c"], style: "", sources: [],
};
const answer = (data: unknown) => vi.mocked(api.get).mockReset().mockResolvedValue({ data });
const show = () => renderAt("/dashboard", <Route path="/dashboard" element={<SectorNewsCard />} />);

describe("SectorNewsCard", () => {
  beforeEach(() => {
    logIn();
    localStorage.removeItem("veilleSeen");
  });

  it("shows the sector news and leads to the veille", async () => {
    answer(READY);
    show();

    expect(await screen.findByText("Le café filtre revient en force.")).toBeInTheDocument();
    expect(screen.getByText("Nouvelle")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Voir ma veille/ })).toHaveAttribute("href", "/analyses");
  });

  it("shows a tip when the web part is missing", async () => {
    answer({ ...READY, webMissing: true, summary: "" });
    show();

    expect(await screen.findByText("Posez une question en fin de post")).toBeInTheDocument();
  });

  it("invites to describe the activity first", async () => {
    answer({ status: "noBusiness" });
    show();

    expect(await screen.findByRole("link", { name: /Décrire mon activité/ })).toHaveAttribute("href", "/settings");
  });

  it("says when the veille is being prepared", async () => {
    answer({ status: "pending", latest: null });
    show();

    expect(await screen.findByRole("status")).toHaveTextContent("Calenpost prépare votre veille");
  });

  it("drops the Nouvelle tag once the veille was opened", async () => {
    localStorage.setItem("veilleSeen", READY.week);
    answer(READY);
    show();

    await screen.findByText("Le café filtre revient en force.");
    expect(screen.queryByText("Nouvelle")).not.toBeInTheDocument();
  });
});
