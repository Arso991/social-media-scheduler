import { Link } from "react-router-dom";
import { ArrowRightIcon, CheckIcon, Clock3Icon } from "lucide-react";
import type { CSSProperties } from "react";
import { PLATFORMS } from "../../assets/assets";
import { useTranslation } from "react-i18next";
import { APP_NAME } from "../../config/brand";

// Three posts of a week, floating beside the closing words
const posts = [
    { key: "post1", day: 0, time: "09:00", platform: "linkedin", done: true, offset: "lg:translate-x-6 -rotate-2" },
    { key: "post2", day: 2, time: "12:30", platform: "facebook", done: true, offset: "lg:-translate-x-4 rotate-1" },
    { key: "post3", day: 5, time: "10:00", platform: "instagram", done: false, offset: "lg:translate-x-10 -rotate-1" },
];

const FloatingPosts = () => {
    const { t, i18n } = useTranslation();
    return (
        <ul aria-hidden className="hidden lg:flex flex-col gap-4">
            {posts.map((post, i) => {
                const Icon = PLATFORMS.find((p) => p.id === post.platform)?.icon;
                const day = new Date(2026, 0, 5 + post.day).toLocaleDateString(i18n.language, { weekday: "long" });
                return (
                    <li
                        key={post.key}
                        className={`float-card ${post.offset} rounded-2xl border border-white/10 bg-white/[0.06] backdrop-blur-sm p-4 flex items-center gap-4 text-left`}
                        style={{ "--i": i } as CSSProperties}
                    >
                        <span className="size-10 shrink-0 rounded-xl bg-white/10 flex items-center justify-center">
                            {Icon && <Icon className="size-4 text-white" />}
                        </span>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm text-white truncate">{t(`home.cta.mock.${post.key}`)}</p>
                            <p className="text-xs text-slate-400 capitalize">
                                {day} · <span className="tabular-nums">{post.time}</span>
                            </p>
                        </div>
                        <span
                            className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                                post.done ? "bg-emerald-400/15 text-emerald-300" : "bg-brand-400/15 text-brand-200"
                            }`}
                        >
                            {post.done ? <CheckIcon className="size-3.5" /> : <Clock3Icon className="size-3.5" />}
                            {post.done ? t("home.cta.mock.published") : t("home.cta.mock.scheduled")}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
};

// The closing panel: the page's one dark region, where the red lights up
// under the mouse (.ink-glow reads the landing's --glow-x / --glow-y).
export default function CTA() {
    const { t } = useTranslation();
    return (
        <section className="py-20">
            <div className="max-w-6xl mx-auto px-5 sm:px-8">
                <div className="relative isolate rounded-3xl overflow-hidden px-8 py-14 sm:p-16 lg:p-20 bg-slate-950 shadow-[0_40px_80px_-40px_rgba(15,23,42,0.6)]">
                    {/* Fixed warm light, and the one that follows the mouse */}
                    <div aria-hidden className="absolute -top-40 -right-32 size-[34rem] rounded-full -z-10 bg-[radial-gradient(circle,rgba(65,154,237,0.28)_0%,transparent_65%)]" />
                    <div aria-hidden className="absolute -bottom-48 -left-40 size-[30rem] rounded-full -z-10 bg-[radial-gradient(circle,rgba(65,154,237,0.14)_0%,transparent_65%)]" />
                    <div aria-hidden className="ink-glow -z-10" />
                    <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-size-[56px_56px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />

                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-12 items-center">
                    <div className="text-center lg:text-left">
                    <div className="mb-6 inline-flex items-center gap-1.5 bg-brand-500/15 border border-brand-400/25 text-brand-300 text-[11px] font-medium tracking-[0.06em] uppercase px-3.5 py-1.5 rounded-full">
                        {t("home.cta.badge")}
                    </div>
                    <h2 className="font-serif text-4xl sm:text-5xl md:text-6xl leading-tight font-medium text-white text-balance">
                        {t("home.cta.title")}
                        <br />
                        <span className="text-brand-400 italic">{t("home.cta.titleAccent")}</span>
                    </h2>
                    <p className="mt-6 text-slate-300 max-w-lg mx-auto lg:mx-0 text-lg">{t("home.cta.subtitle", { appName: APP_NAME })}</p>

                    <div className="mt-10 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
                        <Link to="/login" className="bg-brand-600 text-white border-[1.5px] border-brand-600 rounded-full font-semibold hover:bg-brand-700 hover:border-brand-700 hover:shadow-[0_10px_30px_-6px_rgba(65,154,237,0.6)] inline-flex whitespace-nowrap items-center gap-2 text-[15px] px-10 py-4 w-full sm:w-auto justify-center transition-all">
                            {t("home.cta.primary")} <ArrowRightIcon className="nudge-arrow size-4" />
                        </Link>
                        <a href="#pricing" className="text-white border-[1.5px] border-white/20 rounded-full font-medium hover:bg-white/10 hover:border-white/35 inline-flex whitespace-nowrap items-center gap-2 text-[15px] px-10 py-4 w-full sm:w-auto justify-center transition-all">
                            {t("home.cta.secondary")}
                        </a>
                    </div>

                    <p className="mt-6 text-xs text-slate-400">{t("home.cta.note")}</p>
                    </div>
                    <FloatingPosts />
                    </div>
                </div>
            </div>
        </section>
    );
}
