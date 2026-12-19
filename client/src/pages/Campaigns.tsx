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
import { addDays, campaignSlots, dayKey, networkSlots, type NetworkTime } from "../utils/calendar";
import { STATUS_STYLES } from "../utils/postStatus";
import DateTimeField from "../components/DateTimeField";
import { useAvailablePlatforms } from "../hooks/useAvailablePlatforms";
import NoNetworkHint from "../components/NoNetworkHint";
import { useDraft } from "../hooks/useDraft";

// Same limit as the server
const MAX_POSTS = 30;

const Campaigns = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  // Kept through a reload or a lost connection, until the campaign is made
  const [topic, setTopic] = useDraft("campaigns.topic", "");
  const [platforms, setPlatforms] = useState<string[]>([]);
  // Only connected networks are offered
  const available = useAvailablePlatforms();
  const [tone, setTone] = useState(TONES[0]);
  const [start, setStart] = useState(() => dayKey(addDays(new Date(), 1)));
  const [weeks, setWeeks] = useState(2);
  const [perWeek, setPerWeek] = useState(3);
  const [time, setTime] = useState("09:00");
  // Each network at its own hour, for the whole campaign
  const [perNetwork, setPerNetwork] = useDraft("campaigns.perNetwork", false);
  const [networkTimes, setNetworkTimes] = useDraft<Record<string, NetworkTime>>("campaigns.networkTimes", {});
  const splitByNetwork = perNetwork && platforms.length > 1;
  const timeFor = (p: string): NetworkTime => networkTimes[p] ?? { offset: 0, time };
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
  // With an hour per network: each slot's date for each network
  const bySlot = splitByNetwork
    ? networkSlots(slots, Object.fromEntries(platforms.map((p) => [p, timeFor(p)])))
    : null;
  const sentDates = bySlot ? bySlot.flatMap((s) => Object.values(s)) : slots.map((d) => d.toISOString());
  const lastDate = sentDates.length ? new Date(Math.max(...sentDates.map((d) => new Date(d).getTime()))) : null;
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
    if (slots.length === 0 || sentDates.some((d) => new Date(d).getTime() <= Date.now())) {
      toast.error(t("calendar.errors.past"));
      return;
    }
    setCreating(true);
    try {
      const { data } = await api.post("/api/campaigns", {
        topic,
        tone,
        platforms,
        slots: bySlot ?? sentDates,
      });
      toast.success(t("campaigns.created", { count: data.posts.length }));
      setTopic("");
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
          {available.loaded && available.platforms.length === 0 && <NoNetworkHint />}
          <div className="flex flex-wrap gap-2">
            {available.platforms.map((p) => {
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
          <div className="col-span-2">
            <DateTimeField
              idPrefix="campaign"
              label={t("campaigns.new.start")}
              date={start}
              time={time}
              showRelative={false}
              onChange={(d, h) => {
                setStart(d);
                setTime(h);
              }}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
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
          <div className="col-span-2 sm:col-span-1">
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

        {platforms.length > 1 && (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={perNetwork}
                onChange={(e) => setPerNetwork(e.target.checked)}
                className="accent-brand-500"
              />
              {t("campaigns.new.perNetwork")}
            </label>
            {splitByNetwork && (
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {platforms.map((p) => {
                  const network = PLATFORMS.find((n) => n.id === p);
                  const Icon = network?.icon;
                  const name = network?.name ?? p;
                  const value = timeFor(p);
                  const set = (next: Partial<NetworkTime>) => setNetworkTimes({ ...networkTimes, [p]: { ...value, ...next } });
                  return (
                    <li key={p} className="flex flex-wrap items-center gap-2 px-3 py-2">
                      {Icon && <Icon className="size-4 shrink-0 text-slate-500" aria-hidden />}
                      <span className="flex-1 min-w-24 text-slate-700">{name}</span>
                      <select
                        aria-label={t("campaigns.new.dayFor", { network: name })}
                        className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        value={value.offset}
                        onChange={(e) => set({ offset: Number(e.target.value) as NetworkTime["offset"] })}
                      >
                        {([0, 1, 2] as const).map((offset) => (
                          <option key={offset} value={offset}>
                            {t(`campaigns.new.offset.${offset}`)}
                          </option>
                        ))}
                      </select>
                      <input
                        type="time"
                        aria-label={t("campaigns.new.timeFor", { network: name })}
                        className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
                        value={value.time}
                        onChange={(e) => e.target.value && set({ time: e.target.value })}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {slots.length > 0 && (
          <p className={tooMany ? "text-red-600" : "text-slate-500"}>
            {tooMany
              ? t("campaigns.new.tooMany", { count: slots.length, max: MAX_POSTS })
              : splitByNetwork
                ? t("campaigns.new.summaryPerNetwork", {
                    count: slots.length * platforms.length,
                    slots: slots.length,
                    networks: platforms.length,
                    from: formatDay(slots[0]),
                    to: formatDay(lastDate ?? slots[slots.length - 1]),
                  })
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
              {t("campaigns.new.creating", { count: splitByNetwork ? slots.length * platforms.length : slots.length })}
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
      <div className="w-full lg:w-auto flex-1 min-w-0 bg-white rounded-2xl border border-slate-200 overflow-hidden self-start">
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-slate-100">
          <MegaphoneIcon className="size-4 text-zinc-500" />
          <h3 className="text-slate-900 text-sm">{t("campaigns.list.title")}</h3>
        </div>
        {campaigns.length === 0 ? (
          <p className="px-5 py-10 text-center text-slate-400 text-sm">{t("campaigns.list.empty")}</p>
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
