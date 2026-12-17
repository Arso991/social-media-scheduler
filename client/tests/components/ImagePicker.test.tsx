import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ImagePicker from "../../src/components/ImagePicker";
import TonePicker from "../../src/components/TonePicker";
import api from "../../src/api/axios";
import { useState } from "react";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), defaults: { headers: { common: {} } } },
}));

const photo = {
  id: "1",
  previewUrl: "https://pixabay.com/get/a_640.jpg",
  url: "https://pixabay.com/get/a_1280.jpg",
  pageUrl: "https://pixabay.com/photos/a-1/",
  author: "Ama",
};
const stored = { mediaUrl: "https://res.cloudinary.com/x/image/upload/v1/social-scheduler/a.jpg", mediaType: "image" };

describe("ImagePicker", () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/images/options" ? { stock: true, ai: true } : [photo],
    }));
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: stored });
  });

  it("searches the AI's keywords at once and uses the chosen photo", async () => {
    const onPick = vi.fn();
    render(<ImagePicker initialQuery="coffee cup" onPick={onPick} onClose={() => {}} />);

    await userEvent.click(await screen.findByRole("button", { name: "Utiliser cette photo de Ama" }));

    expect(api.get).toHaveBeenCalledWith("/api/images/search", { params: { q: "coffee cup" } });
    expect(api.post).toHaveBeenCalledWith("/api/images/stock", { url: photo.url });
    await waitFor(() => expect(onPick).toHaveBeenCalledWith(stored));
    expect(screen.getByRole("link", { name: "Pixabay" })).toBeInTheDocument();
  });

  it("creates an AI image from the description", async () => {
    const onPick = vi.fn();
    render(<ImagePicker initialPrompt="a market stall" onPick={onPick} onClose={() => {}} />);

    await userEvent.click(await screen.findByRole("tab", { name: "Image créée par l'IA" }));
    expect(screen.getByLabelText("Décrivez l'image")).toHaveValue("a market stall");
    await userEvent.click(screen.getByRole("button", { name: "Créer l'image" }));

    expect(api.post).toHaveBeenCalledWith("/api/images/generate", { prompt: "a market stall" });
    await waitFor(() => expect(onPick).toHaveBeenCalledWith(stored));
  });

  it("says so when no free image source is configured", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { stock: false, ai: false } });
    render(<ImagePicker onPick={() => {}} onClose={() => {}} />);
    expect(await screen.findByText(/pas encore configurées/)).toBeInTheDocument();
  });
});

describe("TonePicker", () => {
  const Harness = ({ onTone }: { onTone: (t: string) => void }) => {
    const [tone, setTone] = useState("professional");
    return (
      <TonePicker
        value={tone}
        onChange={(t) => {
          setTone(t);
          onTone(t);
        }}
      />
    );
  };

  it("lets the user type their own tone", async () => {
    const onTone = vi.fn();
    render(<Harness onTone={onTone} />);
    expect(screen.getByRole("button", { name: "Professionnel" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(screen.getByRole("button", { name: "Autre ton…" }));
    await userEvent.type(screen.getByLabelText("Votre ton"), "taquin");

    expect(onTone).toHaveBeenLastCalledWith("taquin");
    expect(screen.getByRole("button", { name: "Professionnel" })).toHaveAttribute("aria-pressed", "false");
  });
});

describe("ImagePicker, AI image quota", () => {
  it("shows the images left, and blocks creation once they are used up", async () => {
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data:
        url === "/api/images/options"
          ? { stock: true, ai: true }
          : url === "/api/usage"
            ? {
                resetsAt: "2026-12-18T00:00:00.000Z",
                text: { used: 0, limit: 20 },
                image: { used: 5, limit: 5 },
              }
            : [],
    }));
    render(<ImagePicker initialPrompt="a coffee shop" onPick={() => {}} onClose={() => {}} />);

    await userEvent.click(await screen.findByRole("tab", { name: "Image créée par l'IA" }));

    expect(await screen.findByText(/Plus d'image IA pour aujourd'hui/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Créer l'image" })).toBeDisabled();
  });
});
