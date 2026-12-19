import { useEffect, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRightIcon, CheckCircleIcon, Loader2Icon, SparklesIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import api from "../api/axios";
import { apiErrorMessage } from "../api/errors";
import { PLATFORMS, TONES } from "../assets/assets";
import { APP_NAME } from "../config/brand";
import { useAuth, type Business } from "../context/AuthContext";
import BusinessForm from "../components/BusinessForm";
import MediaField from "../components/MediaField";
import AIQuota from "../components/AIQuota";
import { isExhausted, useAIUsage } from "../hooks/useAIUsage";
import type { PickedImage } from "../components/ImagePicker";
import type { Account } from "../types/types";
import { addDays, startOfDay } from "../utils/calendar";
import { formatDateTime } from "../i18n/format";
import { useClearDrafts, useDraft } from "../hooks/useDraft";

type Step = 1 | 2 | 3;
const STEPS: Step[] = [1, 2, 3];

// Tomorrow at 9:00, local time: a sensible first slot
const tomorrowMorning = () => {
  const d = addDays(startOfDay(new Date()), 1);
  d.setHours(9, 0, 0, 0);
  return d;
};

// First run for a new account: their business, a network, a first post.
// Every step can be skipped; finishing (or skipping) never comes back.
const Welcome = () => {
  const { user, isAuthenticated, updateUser } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const requested = Number(params.get("step"));
  const [step, setStep] = useState<Step>(() =>
    STEPS.includes(requested as Step)
      ? (requested as Step)
      : user?.business?.sector || user?.business?.description
        ? 2
        : 1,
  );
  // Kept through a reload, and while a network is being connected
  const clearDrafts = useClearDrafts();
  const [business, setBusiness] = useDraft<Business>("welcome.business", user?.business ?? {});
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  // Step 3
  const [prompt, setPrompt] = useDraft("welcome.prompt", t("welcome.post.defaultPrompt"));
  const [content, setContent] = useDraft("welcome.content", "");
  const [generationId, setGenerationId] = useDraft<string | null>("welcome.generationId", null);
  const [suggestions, setSuggestions] = useDraft("welcome.suggestions", { query: "", prompt: "" });
  const [media, setMedia] = useDraft<PickedImage | null>("welcome.media", null);
  const [platforms, setPlatforms] = useState<string[] | null>(null);
  const [usageKey, setUsageKey] = useState(0);
  const usage = useAIUsage(usageKey);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    api
      .get<Account[]>("/api/accounts")
      .then(({ data }) => !cancelled && Array.isArray(data) && setAccounts(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.onboardingDone !== false) return <Navigate to="/dashboard" replace />;

  const connected = [
    ...new Set(accounts.filter((a) => a.status === "connected").map((a) => a.platform)),
  ];
  // Only connected networks are offered; until the user picks, all of them
  const chosen = (platforms ?? connected).filter((p) => connected.includes(p));
  const slot = tomorrowMorning();

  const finish = async (message?: string) => {
    setBusy("finish");
    try {
      const { data } = await api.patch("/api/auth/me", { onboardingDone: true });
      clearDrafts("welcome.");
      updateUser(data);
      if (message) toast.success(message);
      navigate(message ? "/calendar" : "/dashboard", { replace: true });
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setBusy(null);
    }
  };

  const saveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("business");
    try {
      const { data } = await api.patch("/api/auth/me", { business });
      updateUser(data);
      setStep(2);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
    } finally {
      setBusy(null);
    }
  };

  const connect = async (platformId: string) => {
    setBusy(platformId);
    try {
      const { data } = await api.get(`/api/oauth/${platformId}/url`);
      window.location.assign(data.url);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setBusy(null);
    }
  };

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setBusy("generate");
    try {
      const { data } = await api.post("/api/posts/generate", {
        prompt,
        tone: TONES[0],
        generateImage: false,
      });
      setContent(data.content);
      setGenerationId(data._id ?? null);
      setSuggestions({ query: data.imageKeywords ?? "", prompt: data.imagePrompt ?? "" });
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
    } finally {
      setBusy(null);
      setUsageKey((n) => n + 1);
    }
  };

  const savePost = async (status: "scheduled" | "draft") => {
    if (chosen.length === 0) {
      toast.error(t("scheduler.errors.selectPlatform"));
      return;
    }
    setBusy(status);
    try {
      await api.post("/api/posts", {
        generationId: generationId ?? undefined,
        content,
        platforms: chosen,
        scheduledFor: slot.toISOString(),
        status,
        mediaUrl: media?.mediaUrl,
        mediaType: media?.mediaType,
      });
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setBusy(null);
      return;
    }
    await finish(status === "scheduled" ? t("welcome.post.scheduledDone") : t("welcome.post.draftDone"));
  };

  const togglePlatform = (id: string) =>
    setPlatforms(chosen.includes(id) ? chosen.filter((p) => p !== id) : [...chosen, id]);

  const titleId = `welcome-step-${step}`;

  return (
    <div className="min-h-screen bg-slate-100 flex items-start sm:items-center justify-center p-4">
      <div className="w-full max-w-xl py-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="" className="size-6.5" />
            <span className="text-xl text-slate-800">{APP_NAME}</span>
          </div>
          <button
            onClick={() => finish()}
            disabled={Boolean(busy)}
            className="text-sm text-slate-500 hover:text-slate-700 disabled:opacity-60"
          >
            {t("welcome.skipAll")}
          </button>
        </div>

        <section aria-labelledby={titleId} className="bg-white rounded-2xl shadow-sm p-6 sm:p-8">
          <p className="text-xs text-slate-400 uppercase">{t("welcome.progress", { step, total: STEPS.length })}</p>
          <div className="flex gap-1.5 mt-2 mb-6" aria-hidden>
            {STEPS.map((s) => (
              <div key={s} className={`h-1 flex-1 rounded-full ${s <= step ? "bg-brand-500" : "bg-slate-200"}`} />
            ))}
          </div>

          {step === 1 && (
            <form onSubmit={saveBusiness} className="space-y-6">
              <div>
                <h1 id={titleId} className="text-2xl text-slate-800">
                  {t("welcome.business.title", { name: user?.name?.split(" ")[0] ?? "" })}
                </h1>
                <p className="text-sm text-slate-500 mt-1">{t("welcome.business.intro")}</p>
              </div>
              <BusinessForm value={business} onChange={setBusiness} />
              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={() => setStep(2)} className="px-4 py-2 rounded-full text-sm text-slate-600 hover:bg-slate-100">
                  {t("welcome.skipStep")}
                </button>
                <button
                  type="submit"
                  disabled={Boolean(busy)}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-sm text-white bg-brand-600 hover:bg-brand-600 disabled:opacity-60"
                >
                  {t("welcome.next")}
                  <ArrowRightIcon className="size-4" />
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h1 id={titleId} className="text-2xl text-slate-800">{t("welcome.network.title")}</h1>
                <p className="text-sm text-slate-500 mt-1">{t("welcome.network.intro")}</p>
              </div>
              <ul className="grid gap-2">
                {PLATFORMS.map((p) => {
                  const isConnected = connected.includes(p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={isConnected || Boolean(busy)}
                        onClick={() => connect(p.id)}
                        className={`w-full flex items-center gap-3 p-3.5 rounded-xl border text-left text-sm ${
                          isConnected
                            ? "border-brand-200 bg-brand-50"
                            : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100 disabled:opacity-60"
                        }`}
                      >
                        <p.icon className={`size-5 ${isConnected ? "text-brand-600" : "text-slate-500"}`} />
                        <span className="flex-1 text-slate-700">{p.name}</span>
                        {isConnected ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                            <CheckCircleIcon className="size-4" />
                            {t("accounts.status.connected")}
                          </span>
                        ) : busy === p.id ? (
                          <Loader2Icon className="size-4 animate-spin text-slate-400" />
                        ) : (
                          <span className="text-xs text-slate-500">{t("welcome.network.connect")}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-slate-400">{t("welcome.network.returnHint")}</p>
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => setStep(1)} className="px-4 py-2 rounded-full text-sm text-slate-600 hover:bg-slate-100">
                  {t("welcome.back")}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-sm text-white bg-brand-600 hover:bg-brand-600"
                >
                  {connected.length > 0 ? t("welcome.next") : t("welcome.network.later")}
                  <ArrowRightIcon className="size-4" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h1 id={titleId} className="text-2xl text-slate-800">{t("welcome.post.title")}</h1>
                <p className="text-sm text-slate-500 mt-1">{t("welcome.post.intro")}</p>
              </div>

              <form onSubmit={generate} className="space-y-2">
                <label htmlFor="welcome-prompt" className="block text-xs text-slate-500 uppercase">
                  {t("welcome.post.promptLabel")}
                </label>
                <textarea
                  id="welcome-prompt"
                  rows={2}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none focus:border-slate-400 resize-none"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <AIQuota usage={usage} kinds={["text"]} />
                  <button
                    type="submit"
                    disabled={Boolean(busy) || !prompt.trim() || isExhausted(usage, "text")}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 ml-auto"
                  >
                    {busy === "generate" ? (
                      <Loader2Icon className="size-4 animate-spin" />
                    ) : (
                      <SparklesIcon className="size-4" />
                    )}
                    {content ? t("welcome.post.regenerate") : t("welcome.post.generate")}
                  </button>
                </div>
              </form>

              {content && (
                <div className="space-y-5">
                  <div>
                    <label htmlFor="welcome-content" className="block text-xs text-slate-500 uppercase mb-2">
                      {t("welcome.post.contentLabel")}
                    </label>
                    <textarea
                      id="welcome-content"
                      rows={7}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-lg text-slate-900 text-sm outline-none focus:border-slate-400"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                    />
                  </div>

                  <MediaField
                    mediaUrl={media?.mediaUrl}
                    mediaType={media?.mediaType}
                    onChange={setMedia}
                    query={suggestions.query}
                    prompt={suggestions.prompt}
                  />

                  {connected.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      {t("networks.none")}{" "}
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="text-brand-700 underline underline-offset-2 hover:text-brand-800"
                      >
                        {t("networks.connect")}
                      </button>
                    </p>
                  ) : (
                  <fieldset>
                    <legend className="block text-xs text-slate-500 uppercase mb-2">{t("scheduler.platforms")}</legend>
                    <div className="flex flex-wrap gap-2">
                      {PLATFORMS.filter((p) => connected.includes(p.id)).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={chosen.includes(p.id)}
                          onClick={() => togglePlatform(p.id)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-sm ${
                            chosen.includes(p.id)
                              ? "border-brand-300 bg-brand-50 text-brand-700"
                              : "border-slate-200 text-slate-600 hover:border-slate-300"
                          }`}
                        >
                          <p.icon className="size-4" />
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  )}

                  {connected.length > 0 && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => savePost("draft")}
                      disabled={Boolean(busy) || !content.trim()}
                      className="px-4 py-2 rounded-full text-sm border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                    >
                      {t("welcome.post.saveDraft")}
                    </button>
                    <button
                      type="button"
                      onClick={() => savePost("scheduled")}
                      disabled={Boolean(busy) || !content.trim()}
                      className="px-5 py-2 rounded-full text-sm text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-60"
                    >
                      {t("welcome.post.schedule", { date: formatDateTime(slot) })}
                    </button>
                  </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setStep(2)} className="px-4 py-2 rounded-full text-sm text-slate-600 hover:bg-slate-100">
                  {t("welcome.back")}
                </button>
                <button
                  type="button"
                  onClick={() => finish()}
                  disabled={Boolean(busy)}
                  className="px-4 py-2 rounded-full text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                >
                  {t("welcome.post.finishWithout")}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default Welcome;
