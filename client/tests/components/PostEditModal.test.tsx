import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PostEditModal from "../../src/components/PostEditModal";
import api from "../../src/api/axios";
import type { Post } from "../../src/types/types";
import { logIn, renderAt } from "../render";
import { toast } from "react-hot-toast";
import type { ScheduleEntry } from "../../src/utils/networkSchedule";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: { headers: { common: {} } } },
}));
vi.mock("react-hot-toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() } }));

const tomorrow = new Date(Date.now() + 86_400_000);
const post = {
  _id: "p1",
  content: "Post sans image",
  platforms: ["linkedin"],
  status: "scheduled",
  scheduledFor: tomorrow.toISOString(),
  createdAt: new Date().toISOString(),
} as unknown as Post;
const STORED = "https://res.cloudinary.com/x/image/upload/v1/ai-generations/a.jpg";

// Each network's date and image sit in its tab: open it first
const openTab = (name: string) =>
  userEvent.click(screen.getByRole("tab", { name: (label) => label.startsWith(name) }));

describe("PostEditModal", () => {
  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/images/options" ? { stock: true, ai: true } : [],
    }));
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: { mediaUrl: STORED, mediaType: "image" } });
    vi.mocked(api.patch).mockReset().mockResolvedValue({ data: { ...post, mediaUrl: STORED, mediaType: "image" } });
  });

  it("adds an AI image to a post without saving or closing it, then saves with the image", async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    renderAt(
      "/",
      <Route path="/" element={<PostEditModal post={post} onClose={onClose} onSaved={onSaved} onDeleted={() => {}} />} />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Ajouter une image" }));
    const picker = await screen.findByRole("dialog", { name: "Choisir une image" });
    await userEvent.click(await within(picker).findByRole("tab", { name: "Image créée par l'IA" }));
    await userEvent.type(within(picker).getByLabelText("Décrivez l'image"), "Un foulard en wax");
    await userEvent.click(within(picker).getByRole("button", { name: "Créer l'image" }));

    // The picker closes with the image; the post itself is untouched so far
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Choisir une image" })).not.toBeInTheDocument());
    expect(api.post).toHaveBeenCalledWith("/api/images/generate", { prompt: "Un foulard en wax" });
    expect(api.patch).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole("img", { name: "Image du post" })).toHaveAttribute("src", STORED);

    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ mediaUrl: STORED });
  });

  it("searches free photos without saving the post", async () => {
    renderAt(
      "/",
      <Route path="/" element={<PostEditModal post={post} onClose={() => {}} onSaved={() => {}} onDeleted={() => {}} />} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Ajouter une image" }));
    const picker = await screen.findByRole("dialog", { name: "Choisir une image" });
    await userEvent.type(await within(picker).findByRole("searchbox"), "café{Enter}");

    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/api/images/search", { params: { q: "café" } }));
    expect(api.patch).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Choisir une image" })).toBeInTheDocument();
  });

  it("unschedules a post after a confirmation: it is saved as a draft", async () => {
    const onSaved = vi.fn();
    vi.mocked(api.patch).mockResolvedValue({ data: { ...post, status: "draft" } });
    renderAt(
      "/",
      <Route path="/" element={<PostEditModal post={post} onClose={() => {}} onSaved={onSaved} onDeleted={() => {}} />} />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Déprogrammer" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Déprogrammer ce post ?" });
    expect(api.patch).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Déprogrammer" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ status: "draft", content: "Post sans image" });
  });

  it("schedules a draft, or keeps it as a draft", async () => {
    const draft = { ...post, status: "draft" } as Post;
    renderAt(
      "/",
      <Route path="/" element={<PostEditModal post={draft} onClose={() => {}} onSaved={() => {}} onDeleted={() => {}} />} />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Enregistrer le brouillon" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ status: "draft" });

    await userEvent.click(screen.getByRole("button", { name: "Programmer" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(2));
    expect(vi.mocked(api.patch).mock.calls[1][1]).toMatchObject({ status: "scheduled" });
  });
});

describe("PostEditModal, one version per network", () => {
  const withVersions = {
    ...post,
    platforms: ["linkedin", "facebook"],
    variants: { linkedin: "Version LinkedIn", facebook: "Version Facebook" },
  } as unknown as Post;

  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockResolvedValue({ data: [] });
    vi.mocked(api.patch).mockReset().mockResolvedValue({ data: withVersions });
  });

  it("edits each network's version in its tab and saves them", async () => {
    renderAt(
      "/",
      <Route path="/" element={<PostEditModal post={withVersions} onClose={() => {}} onSaved={() => {}} onDeleted={() => {}} />} />,
    );

    await userEvent.click(screen.getByRole("tab", { name: /Facebook/ }));
    const box = screen.getByRole("textbox", { name: "Texte pour Facebook" });
    await userEvent.clear(box);
    await userEvent.type(box, "Retouché");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({
      variants: { linkedin: "Version LinkedIn", facebook: "Retouché" },
    });
  });

  it("shows each network's version on a published post", () => {
    renderAt(
      "/",
      <Route
        path="/"
        element={
          <PostEditModal
            post={{ ...withVersions, status: "published", publishedAt: new Date().toISOString() } as Post}
            onClose={() => {}}
            onSaved={() => {}}
            onDeleted={() => {}}
          />
        }
      />,
    );

    expect(screen.getByText("Version LinkedIn")).toBeInTheDocument();
    expect(screen.getByText("Version Facebook")).toBeInTheDocument();
  });
});

describe("PostEditModal networks", () => {
  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/accounts" ? [{ _id: "a1", platform: "linkedin", status: "connected" }] : [],
    }));
  });

  it("offers the connected networks plus the post's own, never the others", async () => {
    const onFacebook = { ...post, platforms: ["facebook"] } as unknown as Post;
    renderAt(
      "/",
      <Route path="/" element={<PostEditModal post={onFacebook} onClose={() => {}} onSaved={() => {}} onDeleted={() => {}} />} />,
    );

    expect(await screen.findByRole("button", { name: "LinkedIn" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Facebook" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Twitter / X" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Instagram" })).not.toBeInTheDocument();
  });
});

describe("PostEditModal, through a reload", () => {
  const open = (onClose = vi.fn(), onSaved = vi.fn()) =>
    renderAt(
      "/",
      <Route path="/" element={<PostEditModal post={post} onClose={onClose} onSaved={onSaved} onDeleted={() => {}} />} />,
    );

  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockImplementation(async (url: string) => ({
      data: url === "/api/accounts" ? [{ _id: "a1", platform: "linkedin", status: "connected" }] : [],
    }));
    vi.mocked(api.patch).mockReset().mockResolvedValue({ data: post });
  });

  it("gives back the unsaved edits when the post is opened again, and says so", async () => {
    const first = open();
    await userEvent.type(screen.getByLabelText("Contenu"), ", relu");
    first.unmount();

    open();
    expect(screen.getByLabelText("Contenu")).toHaveValue("Post sans image, relu");
    expect(screen.getByText(/modifications non enregistrées ont été récupérées/)).toBeInTheDocument();
  });

  it("forgets them once saved", async () => {
    const onSaved = vi.fn();
    const first = open(vi.fn(), onSaved);
    await userEvent.type(screen.getByLabelText("Contenu"), ", relu");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    first.unmount();

    open();
    expect(screen.getByLabelText("Contenu")).toHaveValue("Post sans image");
  });

  it("forgets them when the window is closed on purpose", async () => {
    const first = open();
    await userEvent.type(screen.getByLabelText("Contenu"), ", relu");
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    first.unmount();

    open();
    expect(screen.getByLabelText("Contenu")).toHaveValue("Post sans image");
    expect(screen.queryByText(/modifications non enregistrées/)).not.toBeInTheDocument();
  });
});

describe("PostEditModal, one date per network", () => {
  const twoNetworks = { ...post, platforms: ["linkedin", "facebook"] } as unknown as Post;
  const render = (p: Post, onSaved = vi.fn()) =>
    renderAt("/", <Route path="/" element={<PostEditModal post={p} onClose={() => {}} onSaved={onSaved} onDeleted={() => {}} />} />);

  beforeEach(() => {
    logIn();
    vi.mocked(api.get).mockReset().mockResolvedValue({ data: [] });
    vi.mocked(api.patch).mockReset().mockResolvedValue({ data: twoNetworks });
    vi.mocked(api.post).mockReset().mockResolvedValue({
      data: [
        { ...twoNetworks, platforms: ["linkedin"] },
        { ...twoNetworks, _id: "p2", platforms: ["facebook"] },
      ],
    });
  });

  it("saves the post, then gives each network its own post", async () => {
    const onSaved = vi.fn();
    render(twoNetworks, onSaved);

    await userEvent.click(screen.getByRole("radio", { name: "Une date par réseau" }));
    await openTab("Facebook");
    const facebook = screen.getByRole("group", { name: "Quand publier sur Facebook ?" });
    await userEvent.click(within(facebook).getByRole("button", { name: "18:00" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(api.patch).toHaveBeenCalledTimes(1);
    const [url, body] = vi.mocked(api.post).mock.calls[0] as [string, { schedule: ScheduleEntry[] }];
    expect(url).toBe("/api/posts/p1/split");
    expect(body.schedule.map((e: ScheduleEntry) => e.platform)).toEqual(["linkedin", "facebook"]);
    expect(new Date(body.schedule[1].scheduledFor).getHours()).toBe(18);
    const [saved, created] = onSaved.mock.calls[0];
    expect(saved.platforms).toEqual(["linkedin"]);
    expect(created.map((p: Post) => p._id)).toEqual(["p2"]);
  });

  it("keeps a single post when all go together", async () => {
    render(twoNetworks);
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(api.post).not.toHaveBeenCalled();
  });

  it("offers no choice for a single network or a published post", () => {
    render(post);
    expect(screen.queryByRole("radio", { name: "Une date par réseau" })).not.toBeInTheDocument();
  });

  it("offers to import an image of the user's", () => {
    render(twoNetworks);
    expect(screen.getByLabelText("Importer une image")).toBeInTheDocument();
  });

  it("gives a network its own image: the post is split and that network's post carries it", async () => {
    const own = "https://res.cloudinary.com/c/image/upload/v1/social-scheduler/fb.jpg";
    vi.mocked(api.post).mockImplementation(async (url: string) => ({
      data:
        url === "/api/images/upload"
          ? { mediaUrl: own, mediaType: "image" }
          : [
              { ...twoNetworks, platforms: ["linkedin"] },
              { ...twoNetworks, _id: "p2", platforms: ["facebook"] },
            ],
    }));
    const onSaved = vi.fn();
    render(twoNetworks, onSaved);

    await openTab("Facebook");
    await userEvent.upload(screen.getByLabelText("Changer l'image pour Facebook"), new File(["png"], "fb.png", { type: "image/png" }));
    expect(await screen.findByRole("button", { name: "Reprendre l'image commune pour Facebook" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const split = vi.mocked(api.post).mock.calls.find(([url]) => url === "/api/posts/p1/split")!;
    expect((split[1] as { schedule: ScheduleEntry[] }).schedule).toEqual([
      { platform: "linkedin", scheduledFor: expect.any(String) },
      { platform: "facebook", scheduledFor: expect.any(String), mediaUrl: own },
    ]);
  });

  it("forgets the networks' images once saved", async () => {
    const own = "https://res.cloudinary.com/c/image/upload/v1/social-scheduler/fb.jpg";
    vi.mocked(api.post).mockImplementation(async (url: string) => ({
      data: url === "/api/images/upload" ? { mediaUrl: own, mediaType: "image" } : [twoNetworks, { ...twoNetworks, _id: "p2" }],
    }));
    const onSaved = vi.fn();
    render(twoNetworks, onSaved);

    await openTab("Facebook");
    await userEvent.upload(screen.getByLabelText("Changer l'image pour Facebook"), new File(["png"], "fb.png", { type: "image/png" }));
    await screen.findByRole("button", { name: "Reprendre l'image commune pour Facebook" });
    expect(Object.keys(localStorage).some((k) => k.endsWith("post.p1.images"))).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(Object.keys(localStorage).some((k) => k.includes("post.p1."))).toBe(false);
  });

  it("refuses to save while a network's date is missing, and marks its tab", async () => {
    render(twoNetworks);

    await userEvent.click(screen.getByRole("radio", { name: "Une date par réseau" }));
    await openTab("Facebook");
    fireEvent.change(within(screen.getByRole("group", { name: "Quand publier sur Facebook ?" })).getByLabelText("Date"), { target: { value: "" } });
    expect(screen.getByRole("tab", { name: "Facebook (date à choisir)" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(toast.error).toHaveBeenCalledWith("Choisissez une date et une heure");
    expect(api.patch).not.toHaveBeenCalled();
  });

  it("puts each network's image and date in its text tab when the post has versions", async () => {
    render({ ...twoNetworks, variants: { linkedin: "Version LinkedIn", facebook: "Version Facebook" } } as unknown as Post);

    await userEvent.click(screen.getByRole("radio", { name: "Une date par réseau" }));
    await openTab("Facebook");
    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getByDisplayValue("Version Facebook")).toBeInTheDocument();
    expect(within(panel).getByLabelText("Changer l'image pour Facebook")).toBeInTheDocument();
    expect(within(panel).getByRole("group", { name: "Quand publier sur Facebook ?" })).toBeInTheDocument();
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
  });
});
