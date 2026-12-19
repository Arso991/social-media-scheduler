import { useEffect, useRef, useState } from "react";
import { PLATFORMS, TONES } from "../assets/assets";
import TonePicker from "../components/TonePicker";
import MediaField from "../components/MediaField";
import AIQuota from "../components/AIQuota";
import NetworkSchedule, { NetworkExtras } from "../components/NetworkSchedule";
import { emptySchedule, missingDate, scheduleComplete, schedulePayload, type ScheduleValue } from "../utils/networkSchedule";
import VariantEditor, { type VariantValue } from "../components/VariantEditor";
import ImagePreview from "../components/ImagePreview";
import type { PickedImage } from "../components/ImagePicker";
import { isExhausted, useAIUsage } from "../hooks/useAIUsage";
import type { Post, PostSummary } from "../types/types";
import { useAvailablePlatforms } from "../hooks/useAvailablePlatforms";
import NoNetworkHint from "../components/NoNetworkHint";
import { sameVariants } from "../utils/variants";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  HistoryIcon,
  Loader2Icon,
  TimerIcon,
  Trash2Icon,
  Wand2Icon,
  XIcon,
} from "lucide-react";
import api from "../api/axios";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { formatDateTime, formatShortDateTime } from "../i18n/format";
import { Link, useSearchParams } from "react-router-dom";
import { dayKey } from "../utils/calendar";
import { STATUS_STYLES } from "../utils/postStatus";
import { useConfirm } from "../context/ConfirmContext";
import { useClearDrafts, useDraft } from "../hooks/useDraft";

const GENERATIONS_PAGE = 12;
const AUTOSAVE_MS = 1200;

const draftChanged = (gen: Post, draft: VariantValue) =>
  draft.content !== gen.content || !sameVariants(draft.variants, gen.variants);

// Sent to the server as is; the labels come from the translations.
const AIComposer = () => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  // "Refaire dans ce style" (statistics) opens the page with an idea and a tone
  const [searchParams, setSearchParams] = useSearchParams();
  // What is typed is kept through a reload or a lost connection
  const [prompt, setPrompt] = useDraft("composer.prompt", "");
  const [tone, setTone] = useState(() => searchParams.get("tone") || TONES[0]);
  // The idea and tone of a link are read once: a refresh must not bring them back
  useEffect(() => {
    if (!searchParams.has("idea") && !searchParams.has("tone")) return;
    const idea = searchParams.get("idea");
    if (idea) setPrompt(idea);
    setSearchParams(
      (params) => {
        params.delete("idea");
        params.delete("tone");
        return params;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams, setPrompt]);
  const [generateImage, setGenerateImage] = useState(true);
  const [loading, setLoading] = useState(false);
  const [generations, setGenerations] = useState<Post[]>([]);

  // Networks a version is written for: the connected ones until the user picks
  // Only connected networks are offered
  const available = useAvailablePlatforms();
  const [networks, setNetworks] = useState<string[] | null>(null);
  const chosenNetworks = (networks ?? available.connected).filter((id) => available.connected.includes(id));

  //Scheduling state
  const [activeGeneration, setActiveGeneration] = useState<Post | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  // The texts as edited in the scheduling window
  const [draft, setDraft] = useState<VariantValue>({ content: "", variants: {} });
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  // All networks together, or each at its own date
  // Kept per generation through a reload, until it is scheduled
  const [when, setWhen] = useDraft<ScheduleValue>(
    `composer.schedule.${activeGeneration?._id ?? "none"}`,
    emptySchedule(),
  );
  const clearDrafts = useClearDrafts();
  const [scheduling, setScheduling] = useState(false);
  const [usageKey, setUsageKey] = useState(0);
  const usage = useAIUsage(usageKey);
  const noMoreText = isExhausted(usage, "text");

  // The history, a page at a time: the newest first
  const [total, setTotal] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const fetchGenerations = async (before?: string) => {
    try {
      const { data, headers } = await api.get("/api/posts/generations", {
        params: before ? { limit: GENERATIONS_PAGE, before } : { limit: GENERATIONS_PAGE },
      });
      const page: Post[] = Array.isArray(data) ? data : [];
      setGenerations((list) => (before ? [...list, ...page.filter((g) => !list.some((x) => x._id === g._id))] : page));
      setHasMore(page.length === GENERATIONS_PAGE);
      const count = Number(headers?.["x-total-count"]);
      setTotal(Number.isFinite(count) && headers?.["x-total-count"] !== undefined ? count : null);
    } catch (error) {
      const loginError = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      toast.error(
        loginError.response?.data?.message || loginError.message || "",
      );
    }
  };

  useEffect(() => {
    (async () => await fetchGenerations())();
  }, []);

  const showMore = async () => {
    setLoadingMore(true);
    await fetchGenerations(generations[generations.length - 1]?._id);
    setLoadingMore(false);
  };

  const toggleNetwork = (id: string) =>
    setNetworks(chosenNetworks.includes(id) ? chosenNetworks.filter((x) => x !== id) : [...chosenNetworks, id]);

  const openGeneration = (gen: Post) => {
    setActiveGeneration(gen);
    setSelectedPlatforms((gen.platforms ?? []).filter((p) => available.connected.includes(p)));
    setDraft({ content: gen.content, variants: gen.variants ?? {} });
  };

  // Leaving the page with the window open keeps the edits too
  const pending = useRef<{ gen: Post; draft: VariantValue } | null>(null);
  useEffect(() => {
    pending.current = activeGeneration ? { gen: activeGeneration, draft } : null;
  }, [activeGeneration, draft]);
  useEffect(
    () => () => {
      const left = pending.current;
      if (left && draftChanged(left.gen, left.draft)) {
        api.patch(`/api/posts/generations/${left.gen._id}`, left.draft).catch(() => {});
      }
    },
    [],
  );

  // The edits are saved a moment after typing stops, so a reload or a lost
  // connection loses nothing: the window can stay open
  useEffect(() => {
    const gen = activeGeneration;
    if (!gen || !draftChanged(gen, draft)) return;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.patch(`/api/posts/generations/${gen._id}`, draft);
        const saved = { content: data?.content ?? draft.content, variants: data?.variants ?? draft.variants };
        setActiveGeneration((current) => (current?._id === gen._id ? { ...current, ...saved } : current));
        setGenerations((list) => list.map((g) => (g._id === gen._id ? { ...g, ...saved } : g)));
      } catch {
        // Tried again at the next change, and when the window is closed
      }
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [activeGeneration, draft]);

  // Closing keeps the edits in the generation, for next time
  const closeGeneration = async () => {
    const gen = activeGeneration;
    setActiveGeneration(null);
    pending.current = null;
    if (!gen || !draftChanged(gen, draft)) return;
    try {
      const { data } = await api.patch(`/api/posts/generations/${gen._id}`, draft);
      setGenerations((list) => list.map((g) => (g._id === gen._id ? { ...g, ...data, posts: g.posts } : g)));
    } catch (error) {
      const saveError = error as { response?: { data?: { message?: string } } };
      toast.error(saveError.response?.data?.message || t("composer.errors.saveFailed"));
    }
  };

  // The image is already stored: it is kept on the generation at once, so
  // closing without scheduling does not lose it
  const changeImage = async (image: PickedImage | null) => {
    const gen = activeGeneration;
    if (!gen) return;
    const media = { mediaUrl: image?.mediaUrl ?? "", mediaType: image?.mediaType ?? null };
    const keep = (g: Post) => (g._id === gen._id ? { ...g, ...media } : g);
    setActiveGeneration((current) => (current ? keep(current) : current));
    setGenerations((list) => list.map(keep));
    try {
      await api.patch(`/api/posts/generations/${gen._id}`, { mediaUrl: image?.mediaUrl ?? null });
    } catch (error) {
      const saveError = error as { response?: { data?: { message?: string } } };
      toast.error(saveError.response?.data?.message || t("composer.errors.saveFailed"));
    }
  };

  // An image imported for one network replaces the common one there only;
  // kept on the generation at once, like the common image
  const changeNetworkImage = async (platform: string, mediaUrl: string | null) => {
    const gen = activeGeneration;
    if (!gen) return;
    const keep = (g: Post) => {
      if (g._id !== gen._id) return g;
      const images = { ...(g.mediaByPlatform ?? {}) };
      if (mediaUrl) images[platform] = mediaUrl;
      else delete images[platform];
      return { ...g, mediaByPlatform: images };
    };
    setActiveGeneration((current) => (current ? keep(current) : current));
    setGenerations((list) => list.map(keep));
    try {
      await api.patch(`/api/posts/generations/${gen._id}`, { mediaByPlatform: { [platform]: mediaUrl } });
    } catch (error) {
      const saveError = error as { response?: { data?: { message?: string } } };
      toast.error(saveError.response?.data?.message || t("composer.errors.saveFailed"));
    }
  };

  // A text never scheduled can be thrown away; a scheduled one is deleted as a post
  const deleteGeneration = async (gen: Post) => {
    const ok = await confirm({
      title: t("composer.deleteConfirm.title"),
      message: t("composer.deleteConfirm.message"),
      confirmLabel: t("composer.deleteConfirm.confirm"),
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/api/posts/generations/${gen._id}`);
      clearDrafts(`composer.schedule.${gen._id}`);
      setGenerations((list) => list.filter((g) => g._id !== gen._id));
      setTotal((n) => (n === null ? n : Math.max(0, n - 1)));
      toast.success(t("composer.deleted"));
    } catch (error) {
      const deleteError = error as { response?: { data?: { message?: string } } };
      toast.error(deleteError.response?.data?.message || t("composer.errors.deleteFailed"));
    }
  };

  const handleGenerate = async () => {
    if (!prompt) {
      toast.error(t("composer.errors.emptyPrompt"));
      return;
    }
    if (!tone.trim()) {
      toast.error(t("composer.errors.emptyTone"));
      return;
    }

    setLoading(true);

    try {
      const { data } = await api.post("/api/posts/generate", {
        prompt,
        tone,
        generateImage,
        platforms: chosenNetworks,
      });
      setGenerations([data, ...generations]);
      setTotal((n) => (n === null ? n : n + 1));
      openGeneration(data);
      toast.success(t("composer.generated"));
      if (data.imageError) toast.error(data.imageError, { duration: 6000 });
    } catch (error) {
      const loginError = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      toast.error(
        loginError.response?.data?.message || loginError.message || "",
      );
    } finally {
      setLoading(false);
      setUsageKey((n) => n + 1);
    }
  };

  const handleSchedule = async () => {
    if (!activeGeneration) return;

    if (selectedPlatforms.length === 0) {
      toast.error(t("scheduler.errors.selectPlatform"));
      return;
    }

    if (!scheduleComplete(when, selectedPlatforms)) {
      toast.error(t("scheduler.errors.selectDateTime"));
      return;
    }

    const schedule = schedulePayload(when, selectedPlatforms, activeGeneration.mediaByPlatform);
    setScheduling(true);

    try {
      const { data } = await api.post("/api/posts", {
        generationId: activeGeneration._id,
        content: draft.content,
        // Each network gets the text shown in its tab
        variants: Object.fromEntries(
          selectedPlatforms.map((p) => [p, draft.variants[p] ?? draft.content]),
        ),
        mediaUrl: activeGeneration.mediaUrl || undefined,
        mediaType: activeGeneration.mediaUrl ? activeGeneration.mediaType : undefined,
        platforms: selectedPlatforms,
        ...(schedule
          ? { schedule }
          : { scheduledFor: new Date(`${when.date}T${when.time}`).toISOString() }),
        status: "scheduled",
      });
      // One post, or one per network
      const posts: PostSummary[] = Array.isArray(data) ? data : [data];
      toast.success(t("composer.scheduled"));
      setGenerations((list) =>
        list.map((gen) => (gen._id === activeGeneration._id ? { ...gen, posts } : gen)),
      );
      setActiveGeneration(null);
      setSelectedPlatforms([]);
      clearDrafts(`composer.schedule.${activeGeneration._id}`);
    } catch (error) {
      const loginError = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      toast.error(
        loginError.response?.data?.message || t("composer.errors.scheduleFailed"),
      );
    } finally {
      setScheduling(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-12 pb-20 animate-in fade-in duration-700">
      {/* Input section */}
      <div className="space-y-6 text-center mb-6">
        <h1 className="text-3xl text-slate-700 tracking-tight">
          {t("composer.title")}
        </h1>
        {/* The buttons sit under the text, never over its last lines */}
        <div className="mt-12 bg-white border border-slate-300 rounded-xl focus-within:border-slate-400 transition text-left">
          <textarea
            aria-label={t("composer.title")}
            className="block w-full px-6 pt-6 pb-2 bg-transparent rounded-t-xl text-slate-900 placeholder-slate-400 outline-none resize-none h-40"
            placeholder={t("composer.placeholder")}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-end gap-3 px-2.5 pb-2.5 text-sm">
            <button
              onClick={() => setGenerateImage(!generateImage)}
              aria-pressed={generateImage}
              className="flex items-center gap-3 bg-brand-50 py-2 px-3 rounded-lg"
            >
              <span>{t("composer.aiImage")}</span>
              <div
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none
                ${generateImage ? "bg-brand-500" : "bg-slate-200"}`}
              >
                <span
                  className={`pointer-events-none size-4 transform translate-y-0.5 rounded-full bg-white transition 
                  ${generateImage ? "translate-x-4.5" : "translate-x-0.5"}`}
                ></span>
              </div>
            </button>

            <button
              onClick={handleGenerate}
              disabled={loading || noMoreText || !available.loaded}
              className="bg-brand-600 hover:bg-brand-700 text-white flex items-center gap-2 px-4 py-2 rounded-lg disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  <span>{t("composer.generating")}</span>
                </>
              ) : (
                <>
                  {t("composer.generate")}
                  <ArrowRightIcon className="size-4" />
                </>
              )}
            </button>
          </div>
        </div>

        <fieldset className="flex flex-col items-center gap-2">
          <legend className="sr-only">{t("composer.networks")}</legend>
          {available.platforms.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span aria-hidden="true" className="text-sm text-slate-500">{t("composer.networks")}</span>
            {available.platforms.map((p) => {
              const active = chosenNetworks.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-label={p.name}
                  aria-pressed={active}
                  onClick={() => toggleNetwork(p.id)}
                  className={`p-2.5 rounded-full border transition-all ${
                    active
                      ? "bg-brand-600 border-brand-600 text-white shadow-sm shadow-brand-200"
                      : "bg-white border-slate-200 text-slate-400 hover:border-brand-300 hover:text-brand-600"
                  }`}
                >
                  <p.icon className="size-4" />
                </button>
              );
            })}
          </div>
          )}
          {available.loaded && available.platforms.length === 0 ? (
            <NoNetworkHint />
          ) : (
            <p className="text-xs text-slate-400">
              {chosenNetworks.length ? t("composer.networksHint") : t("composer.networksNone")}
            </p>
          )}
        </fieldset>

        <div className="flex justify-center">
          <TonePicker value={tone} onChange={setTone} />
        </div>
        <p className="text-xs text-slate-400">{t("composer.languageHint")}</p>
        <AIQuota usage={usage} kinds={generateImage ? ["text", "image"] : ["text"]} />
      </div>
      {/* AI Generated Posts */}
      <div className="space-y-6 pt-12 border-t border-slate-100">
        <div className="flex items-center justify-between text-slate-600">
          <div className="flex items-center gap-2">
            <HistoryIcon className="size-5" />
            <h2 className="text-xl">{t("composer.recent")}</h2>
          </div>
          <span>{t("composer.total", { count: total ?? generations.length })}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {generations.map((gen) => {
            // Once scheduled, the card shows the post as it will be published;
            // split by network, it lists each network's post
            const posts = gen.posts ?? [];
            const post = posts.length === 1 ? posts[0] : null;
            // Split by network, the posts share the text and image that go out
            const shown = post ?? (posts[0] ? { ...gen, content: posts[0].content, mediaUrl: posts[0].mediaUrl, mediaType: posts[0].mediaType } : gen);
            const whenOf = (p: PostSummary) => (p.status === "published" ? p.publishedAt : p.scheduledFor);
            const when = post && whenOf(post);
            return (
            <div
              key={gen._id}
              className="group bg-white rounded-2xl border border-slate-100 p-5 hover:border-brand-200 transition-all relative overflow-hidden"
            >
              <div className="flex flex-col h-full space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatDateTime(gen.createdAt)}
                  </span>
                  <span className="text-xs text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full">
                    {t(`composer.tones.${gen.tone?.toLowerCase()}`, {
                      defaultValue: gen.tone,
                    })}
                  </span>
                </div>

                <p className="text-sm text-slate-600 line-clamp-3 leading-relaxed flex-1">
                  {shown.content}
                </p>

                {Object.keys(shown.variants ?? {}).length > 0 && (
                  <p className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span>{t("composer.versions")}</span>
                    {PLATFORMS.filter((p) => shown.variants?.[p.id]).map((p) => (
                      <p.icon key={p.id} role="img" aria-label={p.name} className="size-3.5 text-brand-600" />
                    ))}
                  </p>
                )}

                {shown.mediaUrl && shown.mediaType !== "video" && (
                  <button
                    type="button"
                    onClick={() => setPreview(shown.mediaUrl!)}
                    aria-label={t("images.enlarge")}
                    title={t("images.enlarge")}
                    className="block w-full rounded-xl overflow-hidden border border-slate-50 bg-slate-50 cursor-zoom-in focus-visible:ring-2 focus-visible:ring-brand-500 outline-none"
                  >
                    <img
                      src={shown.mediaUrl}
                      alt={t("composer.generatedImage")}
                      className="w-full aspect-video object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                    />
                  </button>
                )}

                {posts.length > 1 ? (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs text-slate-500">{t("composer.scheduledOn", { count: posts.length })}</p>
                    <ul className="space-y-1.5">
                      {posts.map((p) => {
                        const network = PLATFORMS.find((n) => n.id === p.platforms?.[0]);
                        const at = whenOf(p);
                        return (
                          <li key={p._id} className="flex items-center gap-2 text-xs text-slate-500">
                            {network && <network.icon role="img" aria-label={network.name} className="size-3.5 shrink-0 text-slate-500" />}
                            <span className={`px-2 py-0.5 rounded-full border ${STATUS_STYLES[p.status ?? ""] ?? ""}`}>
                              {t(`calendar.status.${p.status}`, { defaultValue: p.status ?? "" })}
                            </span>
                            {at && <span className="tabular-nums truncate">{formatShortDateTime(at)}</span>}
                            <Link
                              to={`/calendar?date=${at ? dayKey(new Date(at)) : ""}&post=${p._id}`}
                              aria-label={t("composer.seeNetworkInCalendar", { network: network?.name ?? "" })}
                              title={t("composer.seeInCalendar")}
                              className="ml-auto p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <CalendarDaysIcon className="size-3.5" aria-hidden />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : post ? (
                  <div className="space-y-2 pt-2">
                    <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className={`px-2 py-0.5 rounded-full border ${STATUS_STYLES[post.status ?? ""] ?? ""}`}>
                        {t(`calendar.status.${post.status}`, { defaultValue: post.status ?? "" })}
                      </span>
                      {when && <span className="tabular-nums">{formatDateTime(when)}</span>}
                    </p>
                    <Link
                      to={`/calendar?date=${when ? dayKey(new Date(when)) : ""}&post=${post._id}`}
                      className="block text-center bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs py-2.5 rounded-lg transition-colors"
                    >
                      {t("composer.seeInCalendar")}
                    </Link>
                  </div>
                ) : (
                <div className="flex items-center gap-2 pt-2">
                  <button
                    onClick={() => openGeneration(gen)}
                    className="flex-1 bg-slate-100 hover:bg-brand-600 hover:text-white text-slate-600 text-xs py-2.5 rounded-lg transition-all"
                  >
                    {t("composer.schedule")}
                  </button>
                  <button
                    onClick={() => deleteGeneration(gen)}
                    aria-label={t("composer.delete")}
                    title={t("composer.delete")}
                    className="p-2.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <Trash2Icon className="size-4" />
                  </button>
                </div>
                )}
              </div>
            </div>
            );
          })}

          {generations.length === 0 && (
            <div className="col-span-full py-20 text-center space-y-2">
              <div className="size-12 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto text-slate-300">
                <Wand2Icon className="size-6" />
              </div>
              <p className="text-slate-400 text-sm">
                {t("composer.empty")}
              </p>
            </div>
          )}
        </div>

        {hasMore && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={showMore}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm text-slate-700 disabled:opacity-60"
            >
              {loadingMore && <Loader2Icon className="size-4 animate-spin" aria-hidden />}
              {t("composer.showMore")}
            </button>
          </div>
        )}
      </div>
      {/* Scheduler Modal */}
      {preview && <ImagePreview src={preview} onClose={() => setPreview(null)} />}

      {activeGeneration && (
        <div className="fixed inset-0 min-h-screen z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-300">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-generation-title"
            className="bg-white rounded-xl shadow-2xl w-full max-w-4xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-8 py-4 border-b border-slate-100 bg-slate-50/30">
              <h3 id="schedule-generation-title" className="text-slate-900">{t("composer.modal.title")}</h3>
              <button
                onClick={closeGeneration}
                aria-label={t("common.close")}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-400 transition-colors"
              >
                <XIcon className="size-5" />
              </button>
            </div>

            {/* One scroll for the whole window: the texts need room */}
            <div className="flex-1 overflow-y-auto">
            <div className="px-8 pt-6">
              <p className="bg-slate-50 rounded-2xl px-5 py-4 border border-slate-100 text-slate-500 text-sm leading-relaxed whitespace-pre-wrap">
                {activeGeneration.prompt}
              </p>
            </div>

            <div className="p-8 space-y-6">
              <div>
                <span className="block text-xs text-slate-600 uppercase tracking-widest mb-3">
                  {t("composer.modal.channels")}
                </span>
                <div className="flex flex-wrap gap-3">
                  {available.loaded && available.platforms.length === 0 && <NoNetworkHint />}
                  {available.platforms.map((p) => {
                    const active = selectedPlatforms.includes(p.id);

                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-label={p.name}
                        aria-pressed={active}
                        onClick={() =>
                          setSelectedPlatforms((prev) =>
                            prev.includes(p.id)
                              ? prev.filter((x) => x !== p.id)
                              : [...prev, p.id],
                          )
                        }
                        className={`p-2.5 rounded-md border text-xs
                    ${
                      active
                        ? "bg-brand-600 text-white"
                        : "bg-white border-slate-200 text-slate-400 hover:border-slate-300"
                    }`}
                      >
                        <p.icon className="size-4.5" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* The mode and the common date; each network's own date and
                  image sit in its text tab */}
              <NetworkSchedule
                embedded
                idPrefix="compose"
                platforms={selectedPlatforms}
                value={when}
                onChange={setWhen}
              />

              <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 space-y-4">
                <VariantEditor
                  platforms={selectedPlatforms}
                  content={draft.content}
                  variants={draft.variants}
                  onChange={setDraft}
                  flagged={(p) => missingDate(when, selectedPlatforms, p)}
                  extra={(p) => (
                    <NetworkExtras
                      platform={p}
                      idPrefix="compose"
                      platforms={selectedPlatforms}
                      value={when}
                      onChange={setWhen}
                      images={activeGeneration.mediaByPlatform}
                      onImageChange={changeNetworkImage}
                      commonImage={activeGeneration.mediaUrl || null}
                    />
                  )}
                />
                {selectedPlatforms.length > 1 && (
                  <span className="block text-xs text-slate-500 uppercase">{t("networkSchedule.common")}</span>
                )}
                <MediaField
                  mediaUrl={activeGeneration.mediaUrl || null}
                  mediaType={activeGeneration.mediaType}
                  query={activeGeneration.imageKeywords}
                  prompt={activeGeneration.imagePrompt}
                  onChange={changeImage}
                />
              </div>
            </div>

            <div className="px-8 pb-8">
              <button
                onClick={handleSchedule}
                disabled={scheduling}
                className="w-full flex items-center justify-center gap-2 py-3 bg-slate-200 text-slate-700 hover:bg-brand-600 transition hover:text-white rounded-md"
              >
                {scheduling ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : (
                  <TimerIcon className="size-4" />
                )}
                {t("composer.modal.submit")}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AIComposer;
