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

const COMMON = "https://res.cloudinary.com/c/image/upload/v1/social-scheduler/common.jpg";
const HINT = /La même image part partout/;

const Harness = (props: {
  platforms: string[];
  onImageChange?: (p: string, url: string | null) => void;
  images?: Record<string, string>;
  commonImage?: string | null;
  commonVideo?: boolean;
}) => {
  const [value, setValue] = useState(start);
  return (
    <NetworkSchedule
      idPrefix="t"
      platforms={props.platforms}
      value={value}
      onChange={setValue}
      images={props.images}
      onImageChange={props.onImageChange}
      commonImage={props.commonImage === undefined ? COMMON : props.commonImage}
      commonVideo={props.commonVideo}
    />
  );
};

describe("NetworkSchedule", () => {
  it("offers no choice with a single network", () => {
    render(<Harness platforms={["linkedin"]} />);
    expect(screen.queryByRole("radio", { name: "Une date par réseau" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Date")).toHaveValue("2030-01-07");
  });

  it("gives each network its tab with its date, filled with the common date", async () => {
    render(<Harness platforms={["linkedin", "facebook"]} />);
    expect(screen.getByRole("radio", { name: "Tous ensemble" })).toBeChecked();

    await userEvent.click(screen.getByRole("radio", { name: "Une date par réseau" }));

    expect(within(screen.getByRole("group", { name: "Quand publier sur LinkedIn ?" })).getByLabelText("Date")).toHaveValue("2030-01-07");
    await userEvent.click(screen.getByRole("tab", { name: /Facebook/ }));
    expect(within(screen.getByRole("group", { name: "Quand publier sur Facebook ?" })).getByLabelText("Heure")).toHaveValue("09:00");
    expect(screen.queryByRole("group", { name: "LinkedIn" })).not.toBeInTheDocument();
  });

  it("marks the tab of a network whose date is missing", async () => {
    const Empty = () => {
      const [value, setValue] = useState<ScheduleValue>({ ...start, date: "", time: "" });
      return <NetworkSchedule idPrefix="e" platforms={["linkedin", "facebook"]} value={value} onChange={setValue} />;
    };
    render(<Empty />);
    await userEvent.click(screen.getByRole("radio", { name: "Une date par réseau" }));
    expect(screen.getByRole("tab", { name: /Facebook/ })).toHaveAccessibleName("Facebook (date à choisir)");
  });

  it("shows only the mode and the common date when its tabs are elsewhere", async () => {
    render(<NetworkSchedule idPrefix="x" platforms={["linkedin", "facebook"]} value={start} onChange={() => {}} embedded />);
    expect(screen.getByLabelText("Date")).toHaveValue("2030-01-07");
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("imports another image for one network", async () => {
    const url = "https://res.cloudinary.com/c/image/upload/v1/social-scheduler/fb.jpg";
    vi.mocked(api.post).mockResolvedValue({ data: { mediaUrl: url, mediaType: "image" } });
    const onImageChange = vi.fn();
    render(<Harness platforms={["linkedin", "facebook"]} onImageChange={onImageChange} />);

    await userEvent.click(screen.getByRole("tab", { name: /Facebook/ }));
    const input = screen.getByLabelText("Changer l'image pour Facebook");
    await userEvent.upload(input, new File(["png"], "fb.png", { type: "image/png" }));

    await vi.waitFor(() => expect(onImageChange).toHaveBeenCalledWith("facebook", url));
    expect(api.post).toHaveBeenCalledWith("/api/images/upload", expect.any(FormData), expect.anything());
  });

  it("goes back to the common image", async () => {
    const onImageChange = vi.fn();
    render(<Harness platforms={["linkedin", "facebook"]} onImageChange={onImageChange} images={{ facebook: "x.jpg" }} />);
    await userEvent.click(screen.getByRole("tab", { name: /Facebook/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reprendre l'image commune pour Facebook" }));
    expect(onImageChange).toHaveBeenCalledWith("facebook", null);
  });

  it("explains the common image only where it applies", async () => {
    const { rerender } = render(<Harness platforms={["linkedin", "facebook"]} onImageChange={() => {}} />);
    expect(screen.getByText("Image commune")).toBeInTheDocument();
    expect(screen.getByText(HINT)).toBeInTheDocument();

    rerender(<Harness platforms={["linkedin", "facebook"]} onImageChange={() => {}} images={{ linkedin: COMMON }} />);
    expect(screen.getByText("Image importée pour ce réseau")).toBeInTheDocument();
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();

    rerender(<Harness platforms={["linkedin", "facebook"]} onImageChange={() => {}} commonImage={null} />);
    expect(screen.getByText("Pas d'image pour l'instant")).toBeInTheDocument();
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();

    rerender(<Harness platforms={["linkedin", "facebook"]} onImageChange={() => {}} commonImage={null} commonVideo />);
    expect(screen.getByText("Vidéo commune")).toBeInTheDocument();
  });
});
