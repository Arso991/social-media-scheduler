import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Scheduler from "../../src/pages/Scheduler";
import api from "../../src/api/axios";
import { logIn, renderAt } from "../render";
import type { ScheduleEntry } from "../../src/utils/networkSchedule";

// Each network's date sits in its tab: open it first
const openTab = (name: string) =>
  userEvent.click(screen.getByRole("tab", { name: (label) => label.startsWith(name) }));

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: { headers: { common: {} } } },
}));
vi.mock("react-hot-toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() } }));

const routes = <Route path="/schedule" element={<Scheduler />} />;

describe("Write a post, through a reload", () => {
  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/accounts" ? [{ _id: "a1", platform: "linkedin", status: "connected" }] : [],
    }));
  });

  it("gives back the text typed before the reload", async () => {
    const first = renderAt("/schedule", routes);
    await userEvent.type(screen.getByLabelText("Contenu"), "Mon texte en cours");
    first.unmount();

    renderAt("/schedule", routes);
    expect(screen.getByLabelText("Contenu")).toHaveValue("Mon texte en cours");
  });

  it("forgets it once the post is sent", async () => {
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: {} });
    const first = renderAt("/schedule", routes);
    await userEvent.type(screen.getByLabelText("Contenu"), "Envoyé");
    await userEvent.click(await screen.findByRole("button", { name: "LinkedIn" }));
    await userEvent.click(screen.getByRole("button", { name: "Demain" }));
    await userEvent.click(screen.getByRole("button", { name: "09:00" }));
    await userEvent.click(screen.getByRole("button", { name: /^Programmer/ }));
    await vi.waitFor(() => expect(api.post).toHaveBeenCalled());
    await vi.waitFor(() => expect(screen.getByLabelText("Contenu")).toHaveValue(""));
    first.unmount();

    renderAt("/schedule", routes);
    expect(screen.getByLabelText("Contenu")).toHaveValue("");
  });
});

describe("Write a post, one date per network", () => {
  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data:
        url === "/api/accounts"
          ? [
              { _id: "a1", platform: "linkedin", status: "connected" },
              { _id: "a2", platform: "facebook", status: "connected" },
            ]
          : [],
    }));
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: [] });
  });

  const fill = async () => {
    await userEvent.type(screen.getByLabelText("Contenu"), "Texte");
    await userEvent.click(await screen.findByRole("button", { name: "LinkedIn" }));
    await userEvent.click(screen.getByRole("button", { name: "Facebook" }));
    await userEvent.click(screen.getByRole("button", { name: "Demain" }));
    await userEvent.click(screen.getByRole("button", { name: "09:00" }));
  };
  const sent = () => vi.mocked(api.post).mock.calls[0][1] as FormData;

  it("sends one date per network when asked", async () => {
    renderAt("/schedule", routes);
    await fill();
    await userEvent.click(screen.getByRole("radio", { name: "Une date par réseau" }));
    await openTab("Facebook");
    const facebook = screen.getByRole("group", { name: "Quand publier sur Facebook ?" });
    await userEvent.click(within(facebook).getByRole("button", { name: "18:00" }));
    await userEvent.click(screen.getByRole("button", { name: /^Programmer/ }));

    await vi.waitFor(() => expect(api.post).toHaveBeenCalled());
    const schedule = JSON.parse(String(sent().get("schedule")));
    expect(schedule.map((e: ScheduleEntry) => e.platform)).toEqual(["linkedin", "facebook"]);
    expect(new Date(schedule[0].scheduledFor).getHours()).toBe(9);
    expect(new Date(schedule[1].scheduledFor).getHours()).toBe(18);
  });

  it("sends the networks' dates even when no common date was chosen first", async () => {
    renderAt("/schedule", routes);
    await userEvent.type(screen.getByLabelText("Contenu"), "Texte");
    await userEvent.click(await screen.findByRole("button", { name: "LinkedIn" }));
    await userEvent.click(screen.getByRole("button", { name: "Facebook" }));
    await userEvent.click(screen.getByRole("radio", { name: "Une date par réseau" }));
    for (const name of ["LinkedIn", "Facebook"]) {
      await openTab(name);
      const line = screen.getByRole("group", { name: `Quand publier sur ${name} ?` });
      await userEvent.click(within(line).getByRole("button", { name: "Demain" }));
      await userEvent.click(within(line).getByRole("button", { name: "12:30" }));
    }
    await userEvent.click(screen.getByRole("button", { name: /^Programmer/ }));

    await vi.waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(JSON.parse(String(sent().get("schedule")))).toHaveLength(2);
  });

  it("starts on the day given by the calendar, even after an earlier post", async () => {
    const first = renderAt("/schedule?date=2030-03-04", routes);
    await fill();
    await userEvent.click(screen.getByRole("button", { name: /^Programmer/ }));
    await vi.waitFor(() => expect(api.post).toHaveBeenCalled());
    first.unmount();

    renderAt("/schedule?date=2030-05-06", routes);
    expect(screen.getByLabelText("Date")).toHaveValue("2030-05-06");
  });

  it("sends a single date when all go together", async () => {
    renderAt("/schedule", routes);
    await fill();
    await userEvent.click(screen.getByRole("button", { name: /^Programmer/ }));

    await vi.waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(sent().get("schedule")).toBeNull();
    expect(new Date(String(sent().get("scheduledFor"))).getHours()).toBe(9);
  });
});
