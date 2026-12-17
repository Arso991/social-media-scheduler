import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MegaphoneIcon, SparklesIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import api from "../api/axios";
import { apiErrorMessage } from "../api/errors";
import { PLATFORMS, TONES } from "../assets/assets";
import type { Campaign } from "../types/types";
import TonePicker from "../components/TonePicker";
import AIQuota from "../components/AIQuota";
import { isExhausted, useAIUsage } from "../hooks/useAIUsage";
import { addDays, campaignSlots, dayKey } from "../utils/calendar";
import { STATUS_STYLES } from "../utils/postStatus";

// Same limit as the server
const MAX_POSTS = 30;

const Campaigns = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [topic, setTopic] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [tone, setTone] = useState(TONES[0]);
  const [start, setStart] = useState(() => dayKey(addDays(new Date(), 1)));
  const [weeks, setWeeks] = useState(2);
  const [perWeek, setPerWeek] = useState(3);
  const [time, setTime] = useState("09:00");
  const [creating, setCreating] = useState(false);
  const usage = useAIUsage();

  useEffect(() => {
    api
      .get("/api/campaigns")
      .then(({ data }) => setCampaigns(data))
      .catch((error) => toast.error(apiErrorMessage(error, t("common.unexpectedError"))));
  }, [t]);

  const slots = useMemo(
    () => (start && time ? campaignSlots(start, weeks, perWeek, time) : []),
    [start, weeks, perWeek, time],
  );
  const formatDay = (d: Date | string) =>
    new Date(d).toLocaleDateString(i18n.language, { day: "numeric", month: "long" });

  const togglePlatform = (id: string) =>
    setPlatforms((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (platforms.length === 0) {
      toast.error(t("scheduler.errors.selectPlatform"));
      return;
    }
    if (slots.length === 0 || slots[0].getTime() <= Date.now()) {
      toast.error(t("calendar.errors.past"));
      return;
    }
    setCreating(true);
    try {
      const { data } = await api.post("/api/campaigns", {
        topic,
        tone,
        platforms,
        slots: slots.map((d) => d.toISOString()),
      });
      toast.success(t("campaigns.created", { count: data.posts.length }));
      navigate(`/campaigns/${data.campaign._id}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setCreating(false);
    }
  };

  const tooMany = slots.length > MAX_POSTS;
  const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

  return (
    <div className="flex flex-col lg:flex-row gap-6">
      {/* New campaign */}
      <form
        onSubmit={handleCreate}
        className="w-full lg:w-115 shrink-0 bg-white rounded-2xl border border-slate-200 p-6 space-y-5 text-sm self-start"
      >
        <div>
          <h2 className="text-lg text-slate-700">{t("campaigns.new.title")}</h2>
          <p className="text-slate-500 mt-1">{t("campaigns.new.intro")}</p>
        </div>

        <div>
          <label htmlFor="campaign-topic" className="block text-xs text-slate-500 uppercase mb-2">
            {t("campaigns.new.topic")}
          </label>
          <textarea
            id="campaign-topic"
            required
            maxLength={1000}
            rows={4}
            placeholder={t("campaigns.new.topicPlaceholder")}
            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none resize-none"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </div>

        <div>
          <span className="block text-xs text-slate-500 uppercase mb-2">{t("scheduler.platforms")}</span>
          <div className="flex flex-wrap gap-2">
            {PLATFORMS.map((p) => {
              const active = platforms.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePlatform(p.id)}
                  aria-label={p.name}
                  aria-pressed={active}
                  className={`p-2.5 rounded-md border ${
                    active
                      ? "bg-brand-50 border-brand-300 text-brand-600"
                      : "border-slate-200 text-slate-500 hover:border-slate-300"
                  }`}
                >
                  <p.icon className="size-4" />
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span id="campaign-tone" className="block text-xs text-slate-500 uppercase mb-2">{t("campaigns.new.tone")}</span>
          <TonePicker value={tone} onChange={setTone} labelledBy="campaign-tone" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="campaign-start" className="block text-xs text-slate-500 uppercase mb-2">
              {t("campaigns.new.start")}
            </label>
            <input
              id="campaign-start"
              type="date"
              required
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="campaign-time" className="block text-xs text-slate-500 uppercase mb-2">
              {t("campaigns.new.time")}
            </label>
            <input
              id="campaign-time"
              type="time"
              required
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="campaign-weeks" className="block text-xs text-slate-500 uppercase mb-2">
              {t("campaigns.new.duration")}
            </label>
            <select
              id="campaign-weeks"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              value={weeks}
              onChange={(e) => setWeeks(Number(e.target.value))}
            >
              {numbers(8).map((n) => (
                <option key={n} value={n}>
                  {t("campaigns.new.weeks", { count: n })}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="campaign-rhythm" className="block text-xs text-slate-500 uppercase mb-2">
              {t("campaigns.new.rhythm")}
            </label>
            <select
              id="campaign-rhythm"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              value={perWeek}
              onChange={(e) => setPerWeek(Number(e.target.value))}
            >
              {numbers(7).map((n) => (
                <option key={n} value={n}>
                  {t("campaigns.new.perWeek", { count: n })}
                </option>
              ))}
            </select>
          </div>
        </div>

        {slots.length > 0 && (
          <p className={tooMany ? "text-red-600" : "text-slate-500"}>
            {tooMany
              ? t("campaigns.new.tooMany", { count: slots.length, max: MAX_POSTS })
              : t("campaigns.new.summary", {
                  count: slots.length,
                  from: formatDay(slots[0]),
                  to: formatDay(slots[slots.length - 1]),
                })}
          </p>
        )}

        <AIQuota usage={usage} kinds={["text"]} />

        <button
          type="submit"
          disabled={creating || tooMany || isExhausted(usage, "text")}
          className="w-full flex items-center justify-center gap-2 py-3 bg-brand-600 hover:bg-brand-600 text-white rounded-lg disabled:opacity-60"
        >
          {creating ? (
            <>
              <div className="size-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              {t("campaigns.new.creating", { count: slots.length })}
            </>
          ) : (
            <>
              <SparklesIcon className="size-4" />
              {t("campaigns.new.submit")}
            </>
          )}
        </button>
        <p className="text-xs text-slate-400">{t("campaigns.new.draftNote")}</p>
      </form>

      {/* Existing campaigns */}
      <div className="flex-1 min-w-0 bg-white rounded-2xl border border-slate-200 overflow-hidden self-start">
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-slate-100">
          <MegaphoneIcon className="size-4 text-zinc-500" />
          <h3 className="text-slate-900 text-sm">{t("campaigns.list.title")}</h3>
        </div>
        {campaigns.length === 0 ? (
          <p className="py-10 text-center text-slate-400 text-sm">{t("campaigns.list.empty")}</p>
        ) : (
          <ul className="divide-y divide-slate-50">
            {campaigns.map((c) => (
              <li key={c._id}>
                <Link to={`/campaigns/${c._id}`} className="block px-5 py-4 hover:bg-slate-50/60">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-800">{c.title}</span>
                    <span className="text-xs text-slate-400 shrink-0">
                      {formatDay(c.startDate)} → {formatDay(c.endDate)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {Object.entries(c.counts ?? {}).map(([status, n]) => (
                      <span key={status} className={`text-xs px-2 py-0.5 rounded-full border ${STATUS_STYLES[status] ?? ""}`}>
                        {n} · {t(`calendar.status.${status}`)}
                      </span>
                    ))}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default Campaigns;
