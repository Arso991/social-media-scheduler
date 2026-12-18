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
