import {
  ActivityIcon,
  AlertCircleIcon,
  ArrowRightIcon,
  CalendarClockIcon,
  CheckIcon,
  PenLineIcon,
  Wand2Icon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Account, Activity, Post } from "../types/types";
import api from "../api/axios";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { formatDateTime } from "../i18n/format";
import { PLATFORMS } from "../assets/assets";
import SectorNewsCard from "../components/veille/SectorNewsCard";

// How many upcoming posts the dashboard lists before pointing to the calendar
const UPCOMING_LIMIT = 4;

const Dashboard = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [postsRes, accountsRes, activityRes] = await Promise.all([
          api.get("/api/posts"),
          api.get("/api/accounts"),
          api.get("/api/activities"),
        ]);
        setPosts(postsRes.data);
        setAccounts(accountsRes.data);
        setActivities(activityRes.data);
      } catch (error) {
        console.error("Error fetching dashboard data", error);
      }
    };

    fetchDashboardData();
  }, []);

  const scheduled = posts.filter((p) => p.status === "scheduled");
  const upcoming = scheduled
    .filter((p) => p.scheduledFor)
    .sort((a, b) => new Date(a.scheduledFor!).getTime() - new Date(b.scheduledFor!).getTime())
    .slice(0, UPCOMING_LIMIT);

  // Each figure opens the page where you act on it
  const statCards = [
    {
      label: t("dashboard.stats.scheduled"),
      value: scheduled.length,
      dot: "bg-brand-500",
      to: "/calendar",
    },
    {
      label: t("dashboard.stats.published"),
      value: posts.filter((p) => p.status === "published").length,
      dot: "bg-emerald-500",
      to: "/schedule",
    },
    {
      label: t("dashboard.stats.accounts"),
      value: accounts.filter((a) => a.status === "connected").length,
      dot: "bg-slate-400",
      to: "/accounts",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Greeting and the two things you come here to do */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl text-slate-900">
            {t("dashboard.greeting", { name: user?.name ?? "" })}
          </h2>
          <p className="text-slate-500 text-sm mt-0.5">{t("dashboard.intro")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/ai-composer"
            className="inline-flex items-center gap-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-sm px-4 py-2.5 transition-colors"
          >
            <Wand2Icon className="size-4" />
            {t("dashboard.actions.compose")}
          </Link>
          <Link
            to="/schedule"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm px-4 py-2.5 transition-colors"
          >
            <PenLineIcon className="size-4" />
            {t("dashboard.actions.write")}
          </Link>
        </div>
      </div>

      {/* The week's veille, in short */}
      <SectorNewsCard />

      {/* Figures */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {statCards.map((card) => (
          <Link
            key={card.to}
            to={card.to}
            className="group bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 hover:border-brand-200 transition-colors"
          >
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-slate-900 tabular-nums">{card.value}</div>
              <p className="mt-2 flex items-start sm:items-center gap-2 text-xs sm:text-sm text-slate-500">
                <span aria-hidden className={`size-1.5 rounded-full shrink-0 mt-1.5 sm:mt-0 ${card.dot}`} />
                {card.label}
                <ArrowRightIcon
                  aria-hidden
                  className="hidden sm:block size-3.5 ml-auto text-slate-300 group-hover:text-brand-600 group-hover:translate-x-0.5 transition-all"
                />
              </p>
            </div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Next posts going out */}
        <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
            <h2 className="text-slate-900">{t("dashboard.upcoming.title")}</h2>
            <Link to="/calendar" className="text-sm text-brand-700 hover:underline underline-offset-4">
              {t("dashboard.upcoming.seeAll")}
            </Link>
          </div>

          {upcoming.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <CalendarClockIcon className="size-6 text-slate-400 mx-auto mb-3" />
              <p className="text-slate-600">{t("dashboard.upcoming.empty")}</p>
              <Link
                to="/schedule"
                className="mt-3 inline-flex items-center gap-1.5 text-sm text-brand-700 hover:underline underline-offset-4"
              >
                {t("dashboard.upcoming.emptyAction")}
                <ArrowRightIcon className="size-3.5" />
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((post) => (
                <li key={post._id} className="px-6 py-4">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="tabular-nums">{formatDateTime(post.scheduledFor!)}</span>
                    <span className="flex items-center gap-1 ml-auto text-slate-400">
                      {post.platforms?.map((id) => {
                        const meta = PLATFORMS.find((p) => p.id === id);
                        return meta ? <meta.icon key={id} className="size-3.5" aria-label={meta.name} /> : null;
                      })}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700 line-clamp-2">{post.content}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Activity Feed */}
        <section className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
            <h2 className="text-slate-900">{t("dashboard.activity.title")}</h2>
            <span className="text-sm text-slate-500">
              {t("dashboard.activity.count", { count: activities.length })}
            </span>
          </div>

          {activities.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
              <ActivityIcon className="size-6 text-slate-400 mb-3" />
              <p className="text-slate-600">{t("dashboard.activity.empty")}</p>
              <p className="text-sm text-slate-500 mt-1">{t("dashboard.activity.emptyHint")}</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {activities.map((activity, key) => {
                const failed = activity.actionType === "POST_FAILED";
                const Icon = failed ? AlertCircleIcon : CheckIcon;
                return (
                  <li key={key} className="flex items-start gap-4 px-6 py-4">
                    <div
                      className={`size-8 rounded-full flex items-center justify-center shrink-0 ${failed ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}
                    >
                      <Icon className="size-4" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full ${failed ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`}
                        >
                          {failed ? t("dashboard.activity.failed") : t("dashboard.activity.published")}
                        </span>
                        <span className="text-xs text-slate-500 shrink-0 tabular-nums">
                          {formatDateTime(activity.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600">{activity.description}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

export default Dashboard;
