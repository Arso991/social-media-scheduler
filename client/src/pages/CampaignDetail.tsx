import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeftIcon, CalendarDaysIcon, CheckIcon, Trash2Icon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useConfirm } from "../context/ConfirmContext";
import { toast } from "react-hot-toast";
import api from "../api/axios";
import { apiErrorMessage } from "../api/errors";
import { PLATFORMS } from "../assets/assets";
import type { Campaign, Post } from "../types/types";
import PostEditModal from "../components/PostEditModal";
import { formatDateTime } from "../i18n/format";
import { STATUS_STYLES } from "../utils/postStatus";

const PHASE_STYLES: Record<string, string> = {
  teasing: "bg-violet-50 text-violet-700",
  value: "bg-teal-50 text-teal-700",
  proof: "bg-emerald-50 text-emerald-700",
  cta: "bg-orange-50 text-orange-700",
};

const CampaignDetail = () => {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [selected, setSelected] = useState<Post | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api
      .get(`/api/campaigns/${id}`)
      .then(({ data }) => {
        setCampaign(data.campaign);
        setPosts(data.posts);
      })
      .catch((error) => toast.error(apiErrorMessage(error, t("common.unexpectedError"))));
  }, [id, t, reload]);

  const drafts = posts.filter((p) => p.status === "draft").length;

  const handleSchedule = async () => {
    const ok = await confirm({
      title: t("campaigns.detail.scheduleConfirm.title", { count: drafts }),
      message: t("campaigns.detail.scheduleConfirm.message"),
      confirmLabel: t("campaigns.detail.scheduleConfirm.confirm"),
    });
    if (!ok) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/api/campaigns/${id}/schedule`);
      toast.success(t("campaigns.detail.scheduled", { count: data.scheduled }));
      if (data.skipped > 0) toast.error(t("campaigns.detail.skipped", { count: data.skipped }));
      if (data.needImage > 0) toast.error(t("campaigns.detail.needImage", { count: data.needImage }));
      setReload((n) => n + 1);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: t("campaigns.detail.deleteConfirm.title", { title: campaign?.title }),
      message: t("campaigns.detail.deleteNote"),
      confirmLabel: t("campaigns.detail.deleteConfirm.confirm"),
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api.delete(`/api/campaigns/${id}`);
      toast.success(t("campaigns.detail.deleted"));
      navigate("/campaigns");
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setBusy(false);
    }
  };

  if (!campaign) {
    return <div className="py-10 text-center text-slate-400 text-sm">{t("common.loading")}</div>;
  }

  const formatDay = (d: string) =>
    new Date(d).toLocaleDateString(i18n.language, { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="max-w-4xl space-y-6">
      <Link to="/campaigns" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
        <ArrowLeftIcon className="size-4" />
        {t("campaigns.detail.back")}
      </Link>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg text-slate-800">{campaign.title}</h2>
            <p className="text-sm text-slate-500 mt-1">{campaign.topic}</p>
          </div>
          <div className="flex gap-1.5 text-slate-400">
            {campaign.platforms.map((pid) => {
              const meta = PLATFORMS.find((p) => p.id === pid);
              return meta ? <meta.icon key={pid} className="size-4" aria-label={meta.name} /> : null;
            })}
          </div>
        </div>
        <p className="text-sm text-slate-500">
          {t("campaigns.detail.period", {
            count: posts.length,
            from: formatDay(campaign.startDate),
            to: formatDay(campaign.endDate),
          })}
        </p>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          {drafts > 0 && (
            <button
              onClick={handleSchedule}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-white bg-brand-600 hover:bg-brand-600 disabled:opacity-60"
            >
              <CheckIcon className="size-4" />
              {t("campaigns.detail.schedule", { count: drafts })}
            </button>
          )}
          <Link
            to="/calendar"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <CalendarDaysIcon className="size-4" />
            {t("campaigns.detail.openCalendar")}
          </Link>
          <button
            onClick={handleDelete}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-red-600 hover:bg-red-50 disabled:opacity-60 ml-auto"
          >
            <Trash2Icon className="size-4" />
            {t("campaigns.detail.delete")}
          </button>
        </div>
        {drafts > 0 && <p className="text-xs text-slate-400">{t("campaigns.detail.reviewHint")}</p>}
      </section>

      <ol className="space-y-3">
        {posts.map((post) => (
          <li key={post._id}>
            <button
              onClick={() => setSelected(post)}
              className="w-full text-left bg-white rounded-2xl border border-slate-200 p-5 hover:border-slate-300 transition-colors"
            >
              <div className="flex flex-wrap items-center gap-2 mb-2 text-xs">
                <span className="text-slate-500">
                  {post.scheduledFor && formatDateTime(post.scheduledFor)}
                </span>
                {post.campaignPhase && (
                  <span className={`px-2 py-0.5 rounded-full ${PHASE_STYLES[post.campaignPhase] ?? "bg-slate-50"}`}>
                    {t(`campaigns.phases.${post.campaignPhase}`, { defaultValue: post.campaignPhase })}
                  </span>
                )}
                <span className={`px-2 py-0.5 rounded-full border ml-auto ${STATUS_STYLES[post.status ?? ""] ?? ""}`}>
                  {t(`calendar.status.${post.status}`, { defaultValue: post.status ?? "" })}
                </span>
              </div>
              <p className="text-sm text-slate-700 whitespace-pre-wrap line-clamp-5">{post.content}</p>
            </button>
          </li>
        ))}
      </ol>

      {selected && (
        <PostEditModal
          post={selected}
          onClose={() => setSelected(null)}
          onSaved={(saved, created = []) => {
            setPosts((list) =>
              [...list.map((p) => (p._id === saved._id ? saved : p)), ...created]
                .sort(
                  (a, b) =>
                    new Date(a.scheduledFor ?? 0).getTime() - new Date(b.scheduledFor ?? 0).getTime(),
                ),
            );
            setSelected(null);
          }}
          onDeleted={(postId) => {
            setPosts((list) => list.filter((p) => p._id !== postId));
            setSelected(null);
          }}
        />
      )}
    </div>
  );
};

export default CampaignDetail;
