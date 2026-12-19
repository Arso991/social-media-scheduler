import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "../../src/i18n";
import MediaField from "../../src/components/MediaField";

const URL = "https://res.cloudinary.com/c/image/upload/v1/social-scheduler/a.jpg";

describe("MediaField preview", () => {
  it("shows the image in large on click, and closes it with Escape alone", async () => {
    const outer = vi.fn();
    window.addEventListener("keydown", outer);
    render(<MediaField mediaUrl={URL} mediaType="image" onChange={() => {}} />);

    await userEvent.click(screen.getByRole("button", { name: "Agrandir l'image" }));
    const dialog = screen.getByRole("dialog", { name: "Aperçu de l'image" });
    expect(dialog.querySelector("img")).toHaveAttribute("src", URL);

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Aperçu de l'image" })).not.toBeInTheDocument();
    // The window the field sits in stays open
    expect(outer).not.toHaveBeenCalled();
    window.removeEventListener("keydown", outer);
  });

  it("closes with its button", async () => {
    render(<MediaField mediaUrl={URL} mediaType="image" onChange={() => {}} />);

    await userEvent.click(screen.getByRole("button", { name: "Agrandir l'image" }));
    await userEvent.click(screen.getByRole("button", { name: "Fermer l'aperçu" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("MediaField import", () => {
  it("sends a file of the user's and uses the image it gives back", async () => {
    const { default: api } = await import("../../src/api/axios");
    const stored = "https://res.cloudinary.com/c/image/upload/v1/social-scheduler/mine.jpg";
    vi.spyOn(api, "post").mockResolvedValue({ data: { mediaUrl: stored, mediaType: "image" } });
    const onChange = vi.fn();
    render(<MediaField mediaUrl={null} onChange={onChange} />);

    await userEvent.upload(screen.getByLabelText("Importer une image"), new File(["png"], "a.png", { type: "image/png" }));

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith({ mediaUrl: stored, mediaType: "image" }));
    expect(api.post).toHaveBeenCalledWith("/api/images/upload", expect.any(FormData), expect.anything());
  });
});
