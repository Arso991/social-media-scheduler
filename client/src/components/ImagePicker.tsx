import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ImageIcon, Loader2Icon, SearchIcon, SparklesIcon, XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import api from "../api/axios";
import { apiErrorMessage } from "../api/errors";
import AIQuota from "./AIQuota";
import { isExhausted, useAIUsage } from "../hooks/useAIUsage";

type StockPhoto = { id: string; previewUrl: string; url: string; pageUrl: string; author: string };
export type PickedImage = { mediaUrl: string; mediaType: "image" };

interface ImagePickerProps {
  // Suggestions from the AI: stock keywords and an image description
  initialQuery?: string;
  initialPrompt?: string;
  onPick: (image: PickedImage) => void;
  onClose: () => void;
}

type Tab = "stock" | "ai";

// Free images for a post: stock photos (Pixabay) or an image made by AI
const ImagePicker = ({ initialQuery = "", initialPrompt = "", onPick, onClose }: ImagePickerProps) => {
  const { t } = useTranslation();
  const [options, setOptions] = useState<{ stock: boolean; ai: boolean } | null>(null);
  const [tab, setTab] = useState<Tab>("stock");
  const [query, setQuery] = useState(initialQuery);
  const [photos, setPhotos] = useState<StockPhoto[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [busy, setBusy] = useState<string | null>(null);
  const [usageKey, setUsageKey] = useState(0);
  const usage = useAIUsage(usageKey);

  const search = async (q: string) => {
    if (!q.trim()) return;
    setSearching(true);
    try {
      const { data } = await api.get("/api/images/search", { params: { q } });
      setPhotos(data);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    api
      .get("/api/images/options")
      .then(({ data }) => {
        setOptions(data);
        if (!data.stock && data.ai) setTab("ai");
        if (data.stock && initialQuery) search(initialQuery);
      })
      .catch(() => setOptions({ stock: false, ai: false }));
    // Runs once, with the suggestions the picker was opened with
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const pickStock = async (photo: StockPhoto) => {
    setBusy(photo.id);
    try {
      const { data } = await api.post("/api/images/stock", { url: photo.url });
      onPick(data);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setBusy(null);
    }
  };

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    // React events bubble through portals: without this, the edit form the
    // picker was opened from would be submitted too, and close it
    e.stopPropagation();
    setBusy("ai");
    try {
      const { data } = await api.post("/api/images/generate", { prompt });
      onPick(data);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setBusy(null);
      setUsageKey((n) => n + 1);
    }
  };

  // Rendered at the end of <body>: the picker opens from inside other forms
  // (post editing), and a <form> may not contain another one
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="image-picker-title"
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-100 max-h-[90vh] overflow-y-auto max-w-2xl!"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <h2 id="image-picker-title" className="text-slate-700">
            {t("images.title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busy)}
            aria-label={t("common.close")}
            className="flex size-11 items-center justify-center rounded-md hover:bg-slate-100 text-slate-500"
          >
            <XIcon className="size-5" aria-hidden />
          </button>
        </div>

        {options && (options.stock || options.ai) && (
          <div role="tablist" className="flex gap-2 px-5">
            {options.stock && (
              <button
                role="tab"
                type="button"
                aria-selected={tab === "stock"}
                aria-pressed={tab === "stock"}
                onClick={() => setTab("stock")}
                className="px-4 py-1.5 rounded-full text-sm transition-all border inline-flex items-center gap-1.5 bg-white border-slate-200 text-slate-500 hover:border-slate-300 aria-pressed:bg-brand-600 aria-pressed:border-brand-500 aria-pressed:text-white"
              >
                <ImageIcon className="size-4" aria-hidden />
                {t("images.stockTab")}
              </button>
            )}
            {options.ai && (
              <button
                role="tab"
                type="button"
                aria-selected={tab === "ai"}
                aria-pressed={tab === "ai"}
                onClick={() => setTab("ai")}
                className="px-4 py-1.5 rounded-full text-sm transition-all border inline-flex items-center gap-1.5 bg-white border-slate-200 text-slate-500 hover:border-slate-300 aria-pressed:bg-brand-600 aria-pressed:border-brand-500 aria-pressed:text-white"
              >
                <SparklesIcon className="size-4" aria-hidden />
                {t("images.aiTab")}
              </button>
            )}
          </div>
        )}

        <div className="p-5">
          {options === null ? (
            <p className="py-8 text-center text-slate-400">{t("common.loading")}</p>
          ) : !options.stock && !options.ai ? (
            <p className="py-8 text-center text-slate-400">{t("images.unavailable")}</p>
          ) : tab === "stock" ? (
            <>
              <form
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  search(query);
                }}
                className="flex gap-2"
              >
                <input
                  type="search"
                  aria-label={t("images.searchLabel")}
                  placeholder={t("images.searchPlaceholder")}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none focus:border-slate-400"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button type="submit" className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-600 text-white rounded-lg text-sm transition-colors disabled:opacity-60 shrink-0" aria-label={t("images.search")}>
                  {searching ? (
                    <Loader2Icon className="size-5 animate-spin" aria-hidden />
                  ) : (
                    <SearchIcon className="size-5" aria-hidden />
                  )}
                </button>
              </form>

              {photos && photos.length === 0 && (
                <p className="py-8 text-center text-slate-400">{t("images.noResult")}</p>
              )}
              {photos && photos.length > 0 && (
                <ul className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {photos.map((photo) => (
                    <li key={photo.id}>
                      <button
                        type="button"
                        onClick={() => pickStock(photo)}
                        disabled={Boolean(busy)}
                        aria-label={t("images.useBy", { author: photo.author })}
                        className="relative block w-full aspect-4/3 overflow-hidden rounded-md bg-slate-100 hover:ring-2 hover:ring-brand-400 disabled:opacity-60"
                      >
                        <img
                          src={photo.previewUrl}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                        {busy === photo.id && (
                          <span className="absolute inset-0 flex items-center justify-center bg-slate-900/50">
                            <Loader2Icon className="size-6 animate-spin text-white" aria-hidden />
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-xs text-slate-400">
                {t("images.credit")}{" "}
                <a href="https://pixabay.com/" target="_blank" rel="noreferrer" className="underline">
                  Pixabay
                </a>
              </p>
            </>
          ) : (
            <form onSubmit={generate} className="space-y-3">
              <label htmlFor="ai-image-prompt" className="block text-xs text-slate-500 uppercase mb-2">
                {t("images.promptLabel")}
              </label>
              <textarea
                id="ai-image-prompt"
                required
                rows={4}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none focus:border-slate-400 resize-none"
                placeholder={t("images.promptPlaceholder")}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
              <button type="submit" disabled={Boolean(busy) || isExhausted(usage, "image")} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-600 text-white rounded-lg text-sm transition-colors disabled:opacity-60 w-full">
                {busy === "ai" ? (
                  <>
                    <Loader2Icon className="size-5 animate-spin" aria-hidden />
                    {t("images.generating")}
                  </>
                ) : (
                  <>
                    <SparklesIcon className="size-5" aria-hidden />
                    {t("images.generate")}
                  </>
                )}
              </button>
              <AIQuota usage={usage} kinds={["image"]} />
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default ImagePicker;
