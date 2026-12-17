import React, { useEffect, useState } from "react";
import type { Post } from "../types/types";
import { PLATFORMS } from "../assets/assets";
import {
  ArrowRightIcon,
  CalendarIcon,
  ClockIcon,
  ImageIcon,
  SendIcon,
  XIcon,
} from "lucide-react";
import api from "../api/axios";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "../i18n/format";
import ImagePicker, { type PickedImage } from "../components/ImagePicker";

const Scheduler = () => {
  const { t } = useTranslation();
  const [posts, setPosts] = useState<Post[]>([]);
  const [content, setContent] = useState("");
  const [searchParams] = useSearchParams();
  // The calendar links here with ?date=YYYY-MM-DD
  const [scheduledDate, setScheduledDate] = useState(() => {
    const date = searchParams.get("date") ?? "";
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "";
  });
  const [scheduledTime, setScheduledTime] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  // A free stock photo or AI image, already stored by the server
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [picking, setPicking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [asDraft, setAsDraft] = useState(false);

  const fetchPosts = async () => {
    try {
      const { data } = await api.get("/api/posts");
      setPosts(data);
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
    (async () => await fetchPosts())();
    const interval = setInterval(async () => await fetchPosts(), 10000);
    return () => clearInterval(interval);
  }, []);

  const scheduled = posts.filter((p) => p.status === "scheduled");
  const published = posts.filter((p) => p.status === "published");

  const togglePlatform = (id: string) =>
    setSelectedPlatforms((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPlatforms.length === 0) {
      toast.error(t("scheduler.errors.selectPlatform"));
      return;
    }

    if (!scheduledDate || !scheduledTime) {
      toast.error(t("scheduler.errors.selectDateTime"));
      return;
    }

    if (selectedPlatforms.includes("instagram") && !mediaFile && !picked) {
      toast.error(t("scheduler.errors.instagramMedia"));
      return;
    }

    const scheduledFor = new Date(
      `${scheduledDate}T${scheduledTime}`,
    ).toISOString();
    const formData = new FormData();
    formData.append("content", content);
    formData.append("scheduledFor", scheduledFor);
    formData.append("status", asDraft ? "draft" : "scheduled");
    formData.append("platforms", JSON.stringify(selectedPlatforms));
    if (mediaFile) formData.append("media", mediaFile);
    else if (picked) {
      formData.append("mediaUrl", picked.mediaUrl);
      formData.append("mediaType", picked.mediaType);
    }

    setLoading(true);

    try {
      await api.post("/api/posts", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success(asDraft ? t("scheduler.draftSaved") : t("scheduler.success"));
      setContent("");
      setScheduledDate("");
      setScheduledTime("");
      setSelectedPlatforms([]);
      setMediaFile(null);
      setPicked(null);
      setAsDraft(false);
      fetchPosts();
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
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-full">
      {/* Compose Panel */}
      <div className="w-full lg:w-115 shrink-0">
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center gap-2 mb-6">
            <h2 className="text-lg text-slate-700">{t("scheduler.compose")}</h2>
          </div>

          <form className="space-y-5" onSubmit={handleSchedule}>
            {/* Platforms */}
            <div>
              <span className="block text-xs text-slate-500 uppercase mb-2">
                {t("scheduler.platforms")}
              </span>
              <div className="flex flex-wrap gap-3">
                {PLATFORMS.map((p) => {
                  const active = selectedPlatforms.includes(p.id);

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlatform(p.id)}
                      aria-label={p.name}
                      aria-pressed={active}
                      className={`flex items-center gap-1.5 p-3 rounded-md border transition-all duration-150
                      ${
                        active
                          ? "bg-brand-50 border-brand-300 text-brand-600 scale-103"
                          : "border-slate-200 text-slate-500 hover:border-slate-300"
                      }`}
                    >
                      <p.icon className="size-4.5" />
                    </button>
                  );
                })}
              </div>
            </div>
            {/* Content */}
            <div>
              <label
                htmlFor="content"
                className="block text-xs text-slate-500 uppercase mb-2"
              >
                {t("scheduler.content")}
              </label>
              <textarea
                id="content"
                required
                rows={5}
                placeholder={t("scheduler.contentPlaceholder")}
                className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 text-sm placeholder-slate-400 outline-none resize-none"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              <div
                className={`text-right text-xs mt-1 font-medium ${content.length > 270 ? "text-red-500" : "text-slate-400"}`}
              >
                {content.length}/280
              </div>
            </div>
            {/* Media upload */}
            <div>
              <span className="block text-xs text-slate-500 uppercase mb-2">
                {t("scheduler.media")}
              </span>
              {picked && !mediaFile ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  <img
                    src={picked.mediaUrl}
                    alt={t("scheduler.mediaPreview")}
                    className="w-full h-40 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPicked(null)}
                    aria-label={t("scheduler.removeMedia")}
                    className="absolute top-2 right-2 size-7 bg-slate-900/60 hover:bg-slate-900/80 text-white rounded-full flex items-center justify-center transition-colors"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </div>
              ) : mediaFile ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  {mediaFile.type.startsWith("image/") ? (
                    <img
                      src={URL.createObjectURL(mediaFile)}
                      alt={t("scheduler.mediaPreview")}
                      className="w-full h-40 object-cover"
                    />
                  ) : (
                    <video
                      src={URL.createObjectURL(mediaFile)}
                      className="w-full h-40 object-cover"
                      controls
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => setMediaFile(null)}
                    aria-label={t("scheduler.removeMedia")}
                    className="absolute top-2 right-2 size-7 bg-slate-900/60 hover:bg-slate-900/80 text-white rounded-full flex items-center justify-center transition-colors"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 p-5 py-10 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:border-brand-300 hover:bg-brand-50/30 transition-all group">
                  <span className="text-sm text-slate-500 group-hover:text-brand-600">
                    {t("scheduler.upload")}
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) =>
                      e.target.files?.[0] && setMediaFile(e.target.files[0])
                    }
                  />
                </label>
              )}
              {!mediaFile && !picked && (
                <button
                  type="button"
                  onClick={() => setPicking(true)}
                  className="mt-2 w-full flex items-center justify-center gap-2 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-600 hover:border-brand-300 hover:text-brand-600 transition-all"
                >
                  <ImageIcon className="size-4" />
                  {t("scheduler.pickImage")}
                </button>
              )}
              {picking && (
                <ImagePicker
                  onClose={() => setPicking(false)}
                  onPick={(image) => {
                    setPicking(false);
                    setPicked(image);
                  }}
                />
              )}
            </div>
            {/* Date & Time */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="scheduled-date"
                  className="block text-xs text-slate-500 uppercase mb-2"
                >
                  {t("scheduler.date")}
                </label>
                <div className="relative">
                  <CalendarIcon className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-auto" />
                  <input
                    id="scheduled-date"
                    type="date"
                    required
                    className="w-full pl-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="scheduled-time"
                  className="block text-xs text-slate-500 uppercase mb-2"
                >
                  {t("scheduler.time")}
                </label>
                <div className="relative">
                  <ClockIcon className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-auto" />
                  <input
                    id="scheduled-time"
                    type="time"
                    required
                    className="w-full pl-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={asDraft}
                onChange={(e) => setAsDraft(e.target.checked)}
                className="accent-brand-500"
              />
              {t("scheduler.saveAsDraft")}
            </label>
            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3.5 bg-brand-600 hover:bg-brand-700
            transition-all text-white rounded-lg"
            >
              {loading ? (
                <>
                  <div className="size-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {t("scheduler.submitting")}
                </>
              ) : (
                <>
                  {t("scheduler.submit")}
                  <ArrowRightIcon className="size-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Queue Panel */}
      <div className="flex-1 flex flex-col gap-6 min-w-0">
        {/* Upcoming */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 py-4 border-b border-slate-100">
            <CalendarIcon className="size-4 text-zinc-500" />
            <h3 className="text-slate-900 text-sm">{t("scheduler.upcoming")}</h3>
            <span className="ml-auto text-xs font-bold bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded-full">
              {scheduled.length}
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-50">
            {scheduled.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-sm">
                {t("scheduler.noUpcoming")}
              </div>
            ) : (
              scheduled.map((post) => (
                <div
                  key={post._id}
                  className="px-5 py-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex gap-1.5 items-center">
                      {post.platforms?.map((pl: string) => {
                        const meta = PLATFORMS.find((p) => p.id === pl);
                        return meta ? (
                          <meta.icon
                            key={pl}
                            className="size-3.5 text-slate-400"
                          />
                        ) : null;
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      {post.mediaType && (
                        <span
                          className="text-xs bg-slate-100 text-slate-600 border border-slate-200 px-1.5 py-0.5 
                        rounded-md font-semibold capitalize"
                        >
                          {t(`scheduler.mediaType.${post.mediaType}`, {
                            defaultValue: post.mediaType,
                          })}
                        </span>
                      )}
                      <span className="text-xs text-slate-400">
                        {post.scheduledFor && formatDateTime(post.scheduledFor)}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-slate-500 line-clamp-2 max-w-2xl">
                    {post.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
        {/* Published */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 py-4 border-b border-slate-100">
            <SendIcon className="size-4 text-zinc-500" />
            <h3 className="text-slate-900 text-sm">{t("scheduler.published")}</h3>
            <span className="ml-auto text-xs font-bold bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded-full">
              {published.length}
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-50">
            {published.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-sm">
                {t("scheduler.noPublished")}
              </div>
            ) : (
              published.map((post) => (
                <div
                  key={post._id}
                  className="px-5 py-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex gap-1.5 items-center">
                      {post.platforms?.map((pl: string) => {
                        const meta = PLATFORMS.find((p) => p.id === pl);
                        return meta ? (
                          <meta.icon
                            key={pl}
                            className="size-3.5 text-slate-400"
                          />
                        ) : null;
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      {post.mediaType && (
                        <span
                          className="text-xs bg-slate-100 text-slate-600 border border-slate-200 px-1.5 py-0.5 
                        rounded-md font-semibold capitalize"
                        >
                          {t(`scheduler.mediaType.${post.mediaType}`, {
                            defaultValue: post.mediaType,
                          })}
                        </span>
                      )}
                      <span className="text-xs text-slate-400">
                        {formatDateTime(post.publishedAt ?? post.updatedAt)}
                      </span>
                      <span className="text-sm bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-full">
                        {t("scheduler.publishedBadge")}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-slate-500 line-clamp-2 max-w-2xl">
                    {post.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Scheduler;
