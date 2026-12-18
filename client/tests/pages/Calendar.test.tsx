import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route, useLocation } from "react-router-dom";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Calendar from "../../src/pages/Calendar";
import Scheduler from "../../src/pages/Scheduler";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    post: vi.fn(),
    defaults: { headers: { common: {} } },
  },
}));

// "Today" is Wednesday 16 December 2026, 10:00 local time
const NOW = new Date(2026, 11, 16, 10, 0);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 30).toISOString();

const scheduled = {
  _id: "p1",
  content: "Lancement de la boutique",
  platforms: ["linkedin"],
  status: "scheduled",
  scheduledFor: at(18, 9),
  createdAt: at(1, 9),
};
const published = {
  _id: "p2",
  content: "Post déjà publié",
  platforms: ["linkedin"],
  status: "published",
  scheduledFor: at(10, 9),
  publishedAt: at(10, 9),
  createdAt: at(1, 9),
};

// Shows the current address, to check what a refresh would reopen
const Address = () => <output data-testid="address">{useLocation().search}</output>;

const routes = (
  <>
    <Route
      path="/calendar"
      element={
        <>
          <Calendar />
          <Address />
        </>
      }
    />
    <Route path="/schedule" element={<Scheduler />} />
  </>
);

const dataTransfer = () => {
  const data: Record<string, string> = {};
  return {
    setData: (type: string, value: string) => (data[type] = value),
    getData: (type: string) => data[type],
    effectAllowed: "",
  };
};

const dragTo = (chipText: string, day: string) => {
  const transfer = dataTransfer();
  fireEvent.dragStart(screen.getByText(chipText), { dataTransfer: transfer });
  fireEvent.dragOver(screen.getByTestId(`day-${day}`), { dataTransfer: transfer });
  fireEvent.drop(screen.getByTestId(`day-${day}`), { dataTransfer: transfer });
};

describe("Calendar", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    logIn();
    vi.mocked(api.get).mockReset().mockResolvedValue({ data: [scheduled, published] });
    vi.mocked(api.patch).mockReset();
    vi.mocked(api.delete).mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("opens the month and the post named in the address", async () => {
    renderAt("/calendar?date=2027-01-05&post=p1", routes);

    expect(screen.getByRole("heading", { name: /janvier 2027/i })).toBeInTheDocument();
    expect(await screen.findByRole("dialog", { name: /Modifier le post/ })).toBeInTheDocument();
    expect(vi.mocked(api.get).mock.calls[0][1]).toMatchObject({
      params: { from: new Date(2026, 11, 28).toISOString() },
    });
  });

  it("forgets the post from the address once opened, so a refresh does not reopen it", async () => {
    renderAt("/calendar?date=2027-01-05&post=p1", routes);

    await screen.findByRole("dialog", { name: /Modifier le post/ });

    await waitFor(() => expect(screen.getByTestId("address").textContent).toBe("?date=2027-01-05"));
  });

  it("shows the month with each post on its day", async () => {
    renderAt("/calendar", routes);

    expect(screen.getByRole("heading", { name: /décembre 2026/i })).toBeInTheDocument();
    const day18 = screen.getByTestId("day-2026-12-18");
    expect(await within(day18).findByText("Lancement de la boutique")).toBeInTheDocument();
    expect(within(screen.getByTestId("day-2026-12-10")).getByText("Post déjà publié")).toBeInTheDocument();
    // The visible grid, Monday 30 November to Sunday 3 January
    expect(api.get).toHaveBeenCalledWith("/api/posts", {
      params: {
        from: new Date(2026, 10, 30).toISOString(),
        to: new Date(2027, 0, 4).toISOString(),
      },
    });
  });

  it("loads the next month", async () => {
    renderAt("/calendar", routes);
    await userEvent.click(screen.getByRole("button", { name: "Mois suivant" }));

    expect(screen.getByRole("heading", { name: /janvier 2027/i })).toBeInTheDocument();
    await waitFor(() =>
      expect(api.get).toHaveBeenLastCalledWith("/api/posts", {
        params: {
          from: new Date(2026, 11, 28).toISOString(),
          to: new Date(2027, 1, 1).toISOString(),
        },
      }),
    );
  });

  it("moves a post to another day by drag and drop, keeping its time", async () => {
    vi.mocked(api.patch).mockImplementation(async (_url, body) => ({
      data: { ...scheduled, scheduledFor: (body as { scheduledFor: string }).scheduledFor },
    }));
    renderAt("/calendar", routes);
    await screen.findByText("Lancement de la boutique");

    dragTo("Lancement de la boutique", "2026-12-23");

    expect(api.patch).toHaveBeenCalledWith("/api/posts/p1", { scheduledFor: at(23, 9) });
    expect(
      await within(screen.getByTestId("day-2026-12-23")).findByText("Lancement de la boutique"),
    ).toBeInTheDocument();
  });

  it("does not move a post to a past day, nor a published post", async () => {
    renderAt("/calendar", routes);
    await screen.findByText("Lancement de la boutique");

    dragTo("Lancement de la boutique", "2026-12-14");
    dragTo("Post déjà publié", "2026-12-20");

    expect(api.patch).not.toHaveBeenCalled();
  });

  it("puts the post back when the server refuses the move", async () => {
    vi.mocked(api.patch).mockRejectedValue({ response: { data: { message: "Ce post est en cours de publication" } } });
    renderAt("/calendar", routes);
    await screen.findByText("Lancement de la boutique");

    dragTo("Lancement de la boutique", "2026-12-23");

    expect(
      await within(screen.getByTestId("day-2026-12-18")).findByText("Lancement de la boutique"),
    ).toBeInTheDocument();
  });

  it("edits a post from its window", async () => {
    vi.mocked(api.patch).mockResolvedValue({ data: { ...scheduled, content: "Texte revu" } });
    renderAt("/calendar", routes);
    await userEvent.click(await screen.findByText("Lancement de la boutique"));

    const content = screen.getByLabelText("Contenu");
    await userEvent.clear(content);
    await userEvent.type(content, "Texte revu");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(api.patch).toHaveBeenCalledWith("/api/posts/p1", {
      content: "Texte revu",
      platforms: ["linkedin"],
      scheduledFor: at(18, 9),
      status: "scheduled",
    });
    expect(await screen.findByText("Texte revu")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a published post read-only, and deletes after confirmation", async () => {
    vi.mocked(api.delete).mockResolvedValue({ status: 204 });
    renderAt("/calendar", routes);
    await userEvent.click(await screen.findByText("Post déjà publié"));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: "Enregistrer" })).not.toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Supprimer" }));
    expect(api.delete).not.toHaveBeenCalled();
    const confirmDialog = screen.getByRole("alertdialog", { name: "Supprimer ce post ?" });
    expect(confirmDialog).toHaveTextContent("restera en ligne sur vos réseaux");
    await userEvent.click(within(confirmDialog).getByRole("button", { name: "Supprimer" }));

    expect(api.delete).toHaveBeenCalledWith("/api/posts/p2");
    await waitFor(() => expect(screen.queryByText("Post déjà publié")).not.toBeInTheDocument());
  });

  it("opens the scheduler on the chosen day", async () => {
    renderAt("/calendar", routes);
    await userEvent.click(
      screen.getByRole("button", { name: "Programmer un post le 24 décembre 2026" }),
    );

    expect(await screen.findByLabelText("Date")).toHaveValue("2026-12-24");
  });

  describe("on a phone", () => {
    beforeEach(() => {
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(max-width: 767px)",
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
    });
    afterEach(() => vi.unstubAllGlobals());

    it("lists the month day by day instead of the grid", async () => {
      renderAt("/calendar", routes);

      expect(await screen.findByRole("heading", { name: /vendredi 18 décembre/i })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: /jeudi 10 décembre/i })).toBeInTheDocument();
      expect(screen.queryByTestId("day-2026-12-18")).not.toBeInTheDocument();
      expect(screen.getByText("Lancement de la boutique").closest("button")).toHaveTextContent("Programmé");
    });

    it("opens a post from the list", async () => {
      renderAt("/calendar", routes);
      await userEvent.click(await screen.findByText("Lancement de la boutique"));

      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("offers to schedule a post when the month is empty", async () => {
      vi.mocked(api.get).mockResolvedValue({ data: [] });
      renderAt("/calendar", routes);

      await userEvent.click(await screen.findByRole("button", { name: "Programmer un post" }));
      expect(await screen.findByLabelText("Date")).toBeInTheDocument();
    });
  });
});
