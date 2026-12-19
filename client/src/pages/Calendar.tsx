import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import api from "../api/axios";
import { apiErrorMessage } from "../api/errors";
import { PLATFORMS } from "../assets/assets";
import type { Post } from "../types/types";
import PostEditModal from "../components/PostEditModal";
import { addDays, dayKey, isPast, monthGrid, moveToDay, startOfDay, timeKey } from "../utils/calendar";
import { isEditable, STATUS_STYLES } from "../utils/postStatus";
import { useMediaQuery } from "../hooks/useMediaQuery";

const postDate = (post: Post) => new Date(post.scheduledFor ?? post.createdAt);

const Calendar = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  // ?date=AAAA-MM-JJ opens that month, ?post=<id> that post (links from the AI composer)
  const [searchParams, setSearchParams] = useSearchParams();
  const wantedPost = useRef(searchParams.get("post"));
  const [month, setMonth] = useState(() => {
    const asked = new Date(`${searchParams.get("date")}T00:00`);
    const from = isNaN(asked.getTime()) ? new Date() : asked;
    return new Date(from.getFullYear(), from.getMonth(), 1);
  });
  const [posts, setPosts] = useState<Post[]>([]);
  const [selected, setSelected] = useState<Post | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const days = useMemo(() => monthGrid(month), [month]);
  const today = startOfDay(new Date());
  // Phones get a day-by-day list: a 7-column month does not fit a narrow screen
  const compact = useMediaQuery("(max-width: 767px)");

  useEffect(() => {
    // Ignore a slow answer for a month the user has already left
    let current = true;
    api
      .get("/api/posts", {
        params: {
          from: days[0].toISOString(),
          to: addDays(days[days.length - 1], 1).toISOString(),
        },
      })
      .then(({ data }: { data: Post[] }) => {
        if (!current) return;
        setPosts(data);
        const wanted = data.find((post) => post._id === wantedPost.current);
        if (wanted) {
          wantedPost.current = null;
          setSelected(wanted);
          // Opened once: a refresh of the page must not open it again
          setSearchParams(
            (params) => {
              params.delete("post");
              return params;
            },
            { replace: true },
          );
        }
      })
      .catch((error) => toast.error(apiErrorMessage(error, t("common.unexpectedError"))));
    return () => {
      current = false;
    };
  }, [days, t, setSearchParams]);

  const postsByDay = useMemo(() => {
    const map = new Map<string, Post[]>();
    for (const post of posts) {
      const key = dayKey(postDate(post));
      map.set(key, [...(map.get(key) ?? []), post]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => postDate(a).getTime() - postDate(b).getTime());
    }
    return map;
  }, [posts]);

  const agendaDays = days.filter(
    (d) => d.getMonth() === month.getMonth() && postsByDay.has(dayKey(d)),
  );

  const weekdays = useMemo(
    () =>
      days.slice(0, 7).map((d) => d.toLocaleDateString(i18n.language, { weekday: "short" })),
    [days, i18n.language],
  );

  const movePost = async (postId: string, day: Date) => {
    const post = posts.find((p) => p._id === postId);
    if (!post || !isEditable(post.status)) return;
    const target = moveToDay(postDate(post), day);
    if (dayKey(target) === dayKey(postDate(post))) return;
    if (isPast(target) && post.status !== "draft") {
      toast.error(t("calendar.errors.past"));
      return;
    }

    // Optimistic: move it now, put it back if the server says no
    const previous = posts;
    setPosts((list) =>
      list.map((p) => (p._id === postId ? { ...p, scheduledFor: target } : p)),
    );
    try {
      const { data } = await api.patch(`/api/posts/${postId}`, {
        scheduledFor: target.toISOString(),
      });
      setPosts((list) => list.map((p) => (p._id === postId ? data : p)));
      toast.success(t("calendar.moved", { date: target.toLocaleDateString(i18n.language) }));
    } catch (error) {
      setPosts(previous);
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
    }
  };

  const changeMonth = (delta: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-slate-100">
        <h2 className="text-slate-800 capitalize min-w-40">
          {month.toLocaleDateString(i18n.language, { month: "long", year: "numeric" })}
        </h2>
        <div className="flex items-center gap-1">
          <button
            onClick={() => changeMonth(-1)}
            aria-label={t("calendar.previousMonth")}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-500"
          >
            <ChevronLeftIcon className="size-4" />
          </button>
          <button
            onClick={() => {
              const now = new Date();
              setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
            className="px-3 py-1.5 rounded-full text-sm text-slate-600 border border-slate-200 hover:bg-slate-50"
          >
            {t("calendar.today")}
          </button>
          <button
            onClick={() => changeMonth(1)}
            aria-label={t("calendar.nextMonth")}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-500"
          >
            <ChevronRightIcon className="size-4" />
          </button>
        </div>
        <p className="text-xs text-slate-400 ml-auto hidden md:block">{t("calendar.dragHint")}</p>
      </div>

      {compact ? (
        /* Agenda: the month's days that have posts, one under the other */
        agendaDays.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-slate-600">{t("calendar.agenda.empty")}</p>
            <button
              onClick={() => navigate("/schedule")}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-sm px-4 py-2.5"
            >
              <PlusIcon className="size-4" />
              {t("calendar.agenda.newPost")}
            </button>
          </div>
        ) : (
          <ol className="divide-y divide-slate-100">
            {agendaDays.map((day) => {
              const key = dayKey(day);
              const isToday = key === dayKey(today);
              return (
                <li key={key} className="px-4 py-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className={`text-sm first-letter:uppercase ${isToday ? "text-brand-700" : "text-slate-800"}`}>
                      {day.toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long" })}
                      {isToday && (
                        <span className="ml-2 normal-case text-xs rounded-full bg-brand-50 text-brand-700 px-2 py-0.5">
                          {t("calendar.today")}
                        </span>
                      )}
                    </h3>
                    {day >= today && (
                      <button
                        onClick={() => navigate(`/schedule?date=${key}`)}
                        aria-label={t("calendar.newPostOn", {
                          date: day.toLocaleDateString(i18n.language, { dateStyle: "long" }),
                        })}
                        className="p-2 -m-1 rounded-full text-slate-500 hover:bg-slate-100 hover:text-brand-600"
                      >
                        <PlusIcon className="size-4" />
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {(postsByDay.get(key) ?? []).map((post) => (
                      <button
                        key={post._id}
                        onClick={() => setSelected(post)}
                        className="w-full text-left rounded-xl border border-slate-200 p-3 hover:border-brand-200 active:bg-slate-50"
                      >
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="tabular-nums text-slate-700">{timeKey(postDate(post))}</span>
                          {post.platforms?.map((id) => {
                            const meta = PLATFORMS.find((p) => p.id === id);
                            return meta ? <meta.icon key={id} className="size-3.5" aria-label={meta.name} /> : null;
                          })}
                          <span className={`ml-auto px-2 py-0.5 rounded-full border ${STATUS_STYLES[post.status ?? ""] ?? "border-slate-200"}`}>
                            {t(`calendar.status.${post.status}`, { defaultValue: post.status ?? "" })}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-700 line-clamp-2">{post.content}</p>
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        )
      ) : (
      <>
      {/* Grid */}
      <div className="overflow-x-auto">
        <div className="min-w-180">
          <div className="grid grid-cols-7 border-b border-slate-100">
            {weekdays.map((name) => (
              <div key={name} className="px-2 py-2 text-xs text-slate-500 uppercase text-center">
                {name}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const key = dayKey(day);
              const inMonth = day.getMonth() === month.getMonth();
              const isToday = key === dayKey(today);
              const dayPosts = postsByDay.get(key) ?? [];

              return (
                <div
                  key={key}
                  data-testid={`day-${key}`}
                  onDragOver={(e) => {
                    if (day < today) return;
                    e.preventDefault();
                    setDropTarget(key);
                  }}
                  onDragLeave={() => setDropTarget((k) => (k === key ? null : k))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropTarget(null);
                    movePost(e.dataTransfer.getData("text/plain"), day);
                  }}
                  className={`group min-h-28 border-b border-r border-slate-100 p-1.5 flex flex-col gap-1 transition-colors
                    ${inMonth ? "bg-white" : "bg-slate-50/70"}
                    ${dropTarget === key ? "bg-brand-50/60 ring-2 ring-inset ring-brand-200" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs size-6 flex items-center justify-center rounded-full ${
                        isToday
                          ? "bg-brand-600 text-white"
                          : inMonth
                            ? "text-slate-700"
                            : "text-slate-400"
                      }`}
                    >
                      {day.getDate()}
                    </span>
                    {day >= today && (
                      <button
                        onClick={() => navigate(`/schedule?date=${key}`)}
                        aria-label={t("calendar.newPostOn", {
                          date: day.toLocaleDateString(i18n.language, { dateStyle: "long" }),
                        })}
                        className="p-1 rounded-full text-slate-400 hover:bg-slate-100 hover:text-brand-600 opacity-0 group-hover:opacity-100 focus:opacity-100"
                      >
                        <PlusIcon className="size-3.5" />
                      </button>
                    )}
                  </div>

                  {dayPosts.map((post) => {
                    const draggable = isEditable(post.status);
                    return (
                      <button
                        key={post._id}
                        draggable={draggable}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", post._id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onClick={() => setSelected(post)}
                        title={post.content}
                        className={`w-full text-left text-xs px-1.5 py-1 rounded-md border truncate flex items-center gap-1
                          ${STATUS_STYLES[post.status ?? ""] ?? "border-slate-200"}
                          ${draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`}
                      >
                        <span className="shrink-0 tabular-nums">{timeKey(postDate(post))}</span>
                        {post.platforms?.slice(0, 2).map((id) => {
                          const meta = PLATFORMS.find((p) => p.id === id);
                          return meta ? <meta.icon key={id} className="size-3 shrink-0" /> : null;
                        })}
                        <span className="truncate">{post.content}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-2 px-5 py-3 border-t border-slate-100">
        {["draft", "scheduled", "published", "failed"].map((status) => (
          <span key={status} className={`text-xs px-2 py-0.5 rounded-full border ${STATUS_STYLES[status]}`}>
            {t(`calendar.status.${status}`)}
          </span>
        ))}
      </div>
      </>
      )}

      {selected && (
        <PostEditModal
          post={selected}
          onClose={() => setSelected(null)}
          onSaved={(saved, created = []) => {
            setPosts((list) => [...list.map((p) => (p._id === saved._id ? saved : p)), ...created]);
            setSelected(null);
          }}
          onDeleted={(id) => {
            setPosts((list) => list.filter((p) => p._id !== id));
            setSelected(null);
          }}
        />
      )}
    </div>
  );
};

export default Calendar;
