import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "../../src/i18n";
import NetworkSchedule from "../../src/components/NetworkSchedule";
import type { ScheduleValue } from "../../src/utils/networkSchedule";
import api from "../../src/api/axios";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: { headers: { common: {} } } },
}));

const start: ScheduleValue = { mode: "together", date: "2030-01-07", time: "09:00", networks: {} };

const Harness = (props: { platforms: string[]; onImageChange?: (p: string, url: string | null) => void; images?: Record<string, string> }) => {
  const [value, setValue] = useState(start);
  return (
    <NetworkSchedule
      idPrefix="t"
      platforms={props.platforms}
      value={value}
      onChange={setValue}
      images={props.images}
      onImageChange={props.onImageChange}
      commonImage="https://res.cloudinary.com/c/image/upload/v1/social-scheduler/common.jpg"
    />
  );
};

describe("NetworkSchedule", () => {
  it("offers no choice with a single network", () => {
    render(<Harness platforms={["linkedin"]} />);
    expect(screen.queryByRole("radio", { name: "Une date par réseau" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Date")).toHaveValue("2030-01-07");
  });

  it("shows one line per network, filled with the common date", async () => {
    render(<Harness platforms={["linkedin", "facebook"]} />);
    expect(screen.getByRole("radio", { name: "Tous ensemble" })).toBeChecked();

    await userEvent.click(screen.getByRole("radio", { name: "Une date par réseau" }));

    const linkedin = screen.getByRole("group", { name: "LinkedIn" });
    const facebook = screen.getByRole("group", { name: "Facebook" });
    expect(within(linkedin).getByLabelText("Date")).toHaveValue("2030-01-07");
    expect(within(facebook).getByLabelText("Heure")).toHaveValue("09:00");
  });

  it("imports another image for one network", async () => {
    const url = "https://res.cloudinary.com/c/image/upload/v1/social-scheduler/fb.jpg";
    vi.mocked(api.post).mockResolvedValue({ data: { mediaUrl: url, mediaType: "image" } });
    const onImageChange = vi.fn();
    render(<Harness platforms={["linkedin", "facebook"]} onImageChange={onImageChange} />);

    const input = screen.getByLabelText("Changer l'image pour Facebook");
    await userEvent.upload(input, new File(["png"], "fb.png", { type: "image/png" }));

    await vi.waitFor(() => expect(onImageChange).toHaveBeenCalledWith("facebook", url));
    expect(api.post).toHaveBeenCalledWith("/api/images/upload", expect.any(FormData), expect.anything());
  });

  it("goes back to the common image", async () => {
    const onImageChange = vi.fn();
    render(<Harness platforms={["linkedin", "facebook"]} onImageChange={onImageChange} images={{ facebook: "x.jpg" }} />);
    await userEvent.click(screen.getByRole("button", { name: "Reprendre l'image commune pour Facebook" }));
    expect(onImageChange).toHaveBeenCalledWith("facebook", null);
  });
});
