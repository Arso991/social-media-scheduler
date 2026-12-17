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

interface PostEditModalProps {
  post: Post;
  onClose: () => void;
  onSaved: (post: Post) => void;
  onDeleted: (id: string) => void;
}

const PostEditModal = ({ post, onClose, onSaved, onDeleted }: PostEditModalProps) => {
  const { t } = useTranslation();
  const editable = isEditable(post.status);
  const when = new Date(post.scheduledFor ?? post.createdAt);
  const [content, setContent] = useState(post.content);
  const [platforms, setPlatforms] = useState<string[]>(post.platforms ?? []);
  const [date, setDate] = useState(dayKey(when));
  const [time, setTime] = useState(timeKey(when));
  const [asDraft, setAsDraft] = useState(post.status === "draft");
  const [media, setMedia] = useState({ mediaUrl: post.mediaUrl || null, mediaType: post.mediaType ?? null });
  const [saving, setSaving] = useState(false);
  const confirm = useConfirm();

  const togglePlatform = (id: string) =>
    setPlatforms((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (platforms.length === 0) {
      toast.error(t("scheduler.errors.selectPlatform"));
      return;
    }
    const scheduledFor = new Date(`${date}T${time}`);
    if (!asDraft && isPast(scheduledFor)) {
      toast.error(t("calendar.errors.past"));
      return;
    }
    const mediaChanged = media.mediaUrl !== (post.mediaUrl || null);
    setSaving(true);
    try {
      const { data } = await api.patch(`/api/posts/${post._id}`, {
        content,
        platforms,
        scheduledFor: scheduledFor.toISOString(),
        status: asDraft ? "draft" : "scheduled",
        ...(mediaChanged && { mediaUrl: media.mediaUrl }),
      });
      toast.success(t("calendar.edit.saved"));
      onSaved(data);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
    } finally {
      setSaving(false);
    }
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
      onDeleted(post._id);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur">
      <form
        onSubmit={handleSave}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-post-title"
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-100 max-h-full overflow-y-auto"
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
            onClick={onClose}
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

          {!editable ? (
            <>
              <p className="whitespace-pre-wrap text-slate-700">{post.content}</p>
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

              <div>
                <span className="block text-xs text-slate-500 uppercase mb-2">
                  {t("scheduler.media")}
                </span>
                <MediaField
                  mediaUrl={media.mediaUrl}
                  mediaType={media.mediaType}
                  onChange={(image) => setMedia(image ?? { mediaUrl: null, mediaType: null })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-date" className="block text-xs text-slate-500 uppercase mb-2">
                    {t("scheduler.date")}
                  </label>
                  <input
                    id="edit-date"
                    type="date"
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="edit-time" className="block text-xs text-slate-500 uppercase mb-2">
                    {t("scheduler.time")}
                  </label>
                  <input
                    id="edit-time"
                    type="time"
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={asDraft}
                  onChange={(e) => setAsDraft(e.target.checked)}
                  className="accent-brand-500"
                />
                {t("calendar.edit.keepAsDraft")}
              </label>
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
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-full text-white bg-brand-600 hover:bg-brand-600 disabled:opacity-60"
              >
                {saving ? t("calendar.edit.saving") : t("calendar.edit.save")}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

export default PostEditModal;
