import { useState } from "react";
import { Trash2Icon, XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useConfirm } from "../context/ConfirmContext";
import { toast } from "react-hot-toast";
import api from "../api/axios";
import { apiErrorMessage } from "../api/errors";
import { PLATFORMS } from "../assets/assets";
import type { Post } from "../types/types";
import { formatDateTime } from "../i18n/format";
import { dayKey, isPast, timeKey } from "../utils/calendar";
import { isEditable, STATUS_STYLES } from "../utils/postStatus";
import MediaField from "./MediaField";
import VariantEditor from "./VariantEditor";
import NetworkSchedule, { NetworkExtras } from "./NetworkSchedule";
import { missingDate, scheduleComplete, scheduleDates, schedulePayload, type ScheduleValue } from "../utils/networkSchedule";
import { useAvailablePlatforms } from "../hooks/useAvailablePlatforms";
import NoNetworkHint from "./NoNetworkHint";
import { useClearDrafts, useDraft } from "../hooks/useDraft";

interface PostEditModalProps {
  post: Post;
  onClose: () => void;
  // `created`: the other networks' posts, when the post was split by network
  onSaved: (post: Post, created?: Post[]) => void;
  onDeleted: (id: string) => void;
}

const PostEditModal = ({ post, onClose, onSaved, onDeleted }: PostEditModalProps) => {
  const { t } = useTranslation();
  const editable = isEditable(post.status);
  const when = new Date(post.scheduledFor ?? post.createdAt);
  // Unsaved edits are kept through a reload or a lost connection
  const draftKey = `post.${post._id}.`;
  const clearDrafts = useClearDrafts();
  const [content, setContent, , contentRestored] = useDraft(`${draftKey}content`, post.content);
  // Posts written per network keep one text per network
  const hasVersions = Object.keys(post.variants ?? {}).length > 0;
  const [variants, setVariants, , variantsRestored] = useDraft<Record<string, string>>(`${draftKey}variants`, post.variants ?? {});
  const [platforms, setPlatforms, , platformsRestored] = useDraft<string[]>(`${draftKey}platforms`, post.platforms ?? []);
  // Connected networks, plus the post's own so a disconnected one can be taken off
  const available = useAvailablePlatforms(post.platforms ?? []);
  const [date, setDate, , dateRestored] = useDraft(`${draftKey}date`, dayKey(when));
  const [time, setTime, , timeRestored] = useDraft(`${draftKey}time`, timeKey(when));
  // Each network at its own date: the post is split into one post per network
  const [split, setSplit, , splitRestored] = useDraft<Pick<ScheduleValue, "mode" | "networks">>(`${draftKey}split`, {
    mode: "together",
    networks: {},
  });
  const schedule: ScheduleValue = { ...split, date, time };
  const setSchedule = (value: ScheduleValue) => {
    setDate(value.date);
    setTime(value.time);
    setSplit({ mode: value.mode, networks: value.networks });
  };
  const [media, setMedia, , mediaRestored] = useDraft<{ mediaUrl: string | null; mediaType: string | null }>(
    `${draftKey}media`,
    { mediaUrl: post.mediaUrl || null, mediaType: post.mediaType ?? null },
  );
  // An image of its own for a network: that network gets its own post
  const [images, setImages, , imagesRestored] = useDraft<Record<string, string>>(`${draftKey}images`, {});
  const changeNetworkImage = (platform: string, mediaUrl: string | null) =>
    setImages((prev) => {
      const next = { ...prev };
      if (mediaUrl) next[platform] = mediaUrl;
      else delete next[platform];
      return next;
    });
  const restored =
    editable &&
    (contentRestored ||
      variantsRestored ||
      platformsRestored ||
      dateRestored ||
      timeRestored ||
      mediaRestored ||
      splitRestored ||
      imagesRestored);
  // Closing on purpose gives the edits up
  const close = () => {
    clearDrafts(draftKey);
    onClose();
  };
  const [saving, setSaving] = useState(false);
  const confirm = useConfirm();

  const togglePlatform = (id: string) =>
    setPlatforms((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  // A draft is never published; anything else saved goes (back) in the queue
  const save = async (status: "draft" | "scheduled", savedMessage = t("calendar.edit.saved")) => {
    if (platforms.length === 0) {
      toast.error(t("scheduler.errors.selectPlatform"));
      return;
    }
    if (!scheduleComplete(schedule, platforms)) {
      toast.error(t("scheduler.errors.selectDateTime"));
      return;
    }
    const entries = platforms.length > 1 ? schedulePayload(schedule, platforms, images) : null;
    const scheduledFor = entries ? new Date(entries[0].scheduledFor) : new Date(`${date}T${time}`);
    if (status === "scheduled" && scheduleDates(schedule, platforms).some(isPast)) {
      toast.error(t("calendar.errors.past"));
      return;
    }
    const mediaChanged = media.mediaUrl !== (post.mediaUrl || null);
    setSaving(true);
    try {
      const { data } = await api.patch(`/api/posts/${post._id}`, {
        content,
        platforms,
        ...(hasVersions && {
          variants: Object.fromEntries(platforms.map((p) => [p, variants[p] ?? content])),
        }),
        scheduledFor: scheduledFor.toISOString(),
        status,
        ...(mediaChanged && { mediaUrl: media.mediaUrl }),
      });
      // Then each network gets its own post; if that fails, the edits are saved
      // and the post stays whole
      if (entries) {
        const { data: posts } = await api.post(`/api/posts/${post._id}/split`, { schedule: entries });
        toast.success(savedMessage);
        clearDrafts(draftKey);
        onSaved(posts[0], posts.slice(1));
        return;
      }
      toast.success(savedMessage);
      clearDrafts(draftKey);
      onSaved(data);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    save("scheduled");
  };

  const handleUnschedule = async () => {
    const ok = await confirm({
      title: t("calendar.edit.unscheduleConfirm.title"),
      message: t("calendar.edit.unscheduleConfirm.message"),
      confirmLabel: t("calendar.edit.unschedule"),
    });
    if (ok) save("draft", t("calendar.edit.unscheduled"));
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: t("calendar.edit.deleteConfirm.title"),
      message:
        post.status === "published"
          ? t("calendar.edit.publishedStaysOnline")
          : t("calendar.edit.deleteConfirm.message"),
      confirmLabel: t("calendar.edit.delete"),
      tone: "danger",
    });
    if (!ok) return;
    setSaving(true);
    try {
      await api.delete(`/api/posts/${post._id}`);
      toast.success(t("calendar.edit.deleted"));
      clearDrafts(draftKey);
      onDeleted(post._id);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setSaving(false);
    }
  };

  const scheduleProps = {
    idPrefix: "edit",
    platforms,
    value: schedule,
    onChange: setSchedule,
    allowPast: true,
    images,
    onImageChange: changeNetworkImage,
    commonImage: media.mediaType === "image" ? media.mediaUrl : null,
    commonVideo: media.mediaType === "video" && Boolean(media.mediaUrl),
  };
  const mediaField = (
    <div>
      <span className="block text-xs text-slate-500 uppercase mb-2">{t("scheduler.media")}</span>
      <MediaField
        mediaUrl={media.mediaUrl}
        mediaType={media.mediaType}
        onChange={(image) => setMedia(image ?? { mediaUrl: null, mediaType: null })}
      />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur">
      <form
        onSubmit={handleSave}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-post-title"
        className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl border border-slate-100 max-h-full overflow-y-auto"
      >
        <div className="flex items-center justify-between px-6 py-4 shadow">
          <h3 id="edit-post-title" className="text-slate-700 flex items-center gap-2">
            {editable ? t("calendar.edit.title") : t("calendar.edit.viewTitle")}
            <span className={`text-xs px-2 py-0.5 rounded-full border ${STATUS_STYLES[post.status ?? ""] ?? ""}`}>
              {t(`calendar.status.${post.status}`, { defaultValue: post.status ?? "" })}
            </span>
          </h3>
          <button
            type="button"
            onClick={close}
            aria-label={t("common.close")}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-500"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm">
          {post.status === "failed" && post.error && (
            <p className="p-3 rounded-lg bg-amber-50 border border-amber-100 text-amber-800">
              {t("calendar.edit.failedBecause", { error: post.error })}
            </p>
          )}

          {restored && (
            <p className="p-3 rounded-lg bg-brand-50 border border-brand-100 text-brand-700">
              {t("calendar.edit.restored")}
            </p>
          )}

          {!editable ? (
            <>
              {hasVersions ? (
                <div className="space-y-3">
                  {PLATFORMS.filter((p) => (post.platforms as string[] | undefined)?.includes(p.id)).map((p) => (
                    <div key={p.id}>
                      <p className="flex items-center gap-1.5 text-xs text-slate-500 uppercase mb-1">
                        <p.icon className="size-3.5" aria-hidden="true" />
                        {p.name}
                      </p>
                      <p className="whitespace-pre-wrap text-slate-700">{post.variants?.[p.id] ?? post.content}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="whitespace-pre-wrap text-slate-700">{post.content}</p>
              )}
              {post.mediaUrl && post.mediaType === "image" && (
                <img src={post.mediaUrl} alt="" className="rounded-xl max-h-60 object-cover" />
              )}
              <p className="text-slate-500">
                {post.status === "published" && post.publishedAt
                  ? t("calendar.edit.publishedAt", { date: formatDateTime(post.publishedAt) })
                  : t("calendar.edit.publishingNow")}
              </p>
            </>
          ) : (
            <>
              <div>
                <span className="block text-xs text-slate-500 uppercase mb-2">
                  {t("scheduler.platforms")}
                </span>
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

              {hasVersions ? (
                <>
                  {/* The mode and the common date; each network's own date
                      and image sit in its text tab */}
                  <NetworkSchedule embedded {...scheduleProps} />
                  <VariantEditor
                    platforms={platforms}
                    content={content}
                    variants={variants}
                    rows={6}
                    onChange={(next) => {
                      setContent(next.content);
                      setVariants(next.variants);
                    }}
                    flagged={(p) => missingDate(schedule, platforms, p)}
                    extra={(p) => <NetworkExtras platform={p} {...scheduleProps} />}
                  />
                  {mediaField}
                </>
              ) : (
                <>
                  {/* Same order as with versions: when, then what */}
                  <NetworkSchedule {...scheduleProps} />
                  <div>
                    <label htmlFor="edit-content" className="block text-xs text-slate-500 uppercase mb-2">
                      {t("scheduler.content")}
                    </label>
                    <textarea
                      id="edit-content"
                      required
                      rows={6}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none resize-y"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                    />
                  </div>
                  {mediaField}
                </>
              )}
            </>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            {post.status !== "publishing" ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-red-600 hover:bg-red-50 disabled:opacity-60"
              >
                <Trash2Icon className="size-4" />
                {t("calendar.edit.delete")}
              </button>
            ) : (
              <span />
            )}
            {editable && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={post.status === "draft" ? () => save("draft") : handleUnschedule}
                  disabled={saving}
                  className="px-4 py-2 rounded-full text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-60"
                >
                  {post.status === "draft" ? t("calendar.edit.saveDraft") : t("calendar.edit.unschedule")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-full text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-60"
                >
                  {saving
                    ? t("calendar.edit.saving")
                    : post.status === "draft"
                      ? t("calendar.edit.schedule")
                      : t("calendar.edit.save")}
                </button>
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

export default PostEditModal;
