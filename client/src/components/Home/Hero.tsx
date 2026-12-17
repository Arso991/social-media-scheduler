import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ArrowRightIcon, CheckIcon, Clock3Icon, DotIcon } from "lucide-react";
import { APP_NAME } from "../../config/brand";
import { PLATFORMS } from "../../assets/assets";
import { useTranslation } from "react-i18next";

const SCHEDULED_MS = 3600;
const PUBLISHED_MS = 2400;
const livePlatforms = PLATFORMS.filter((p) => p.id === "linkedin" || p.id === "facebook");

// The mockup's live post: a countdown, then "published", the counter goes
// up, and again. Runs only while the mockup is on screen.
const useAutoPublish = () => {
    const ref = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(false);
    const [loop, setLoop] = useState({ cycle: 0, published: false, count: 0 });

    useEffect(() => {
        const el = ref.current;
        if (!el || typeof IntersectionObserver === "undefined") return;
        const observer = new IntersectionObserver(([entry]) => {
            setVisible(entry.isIntersecting);
            // Back on screen: start a fresh countdown rather than a half-done one
            if (entry.isIntersecting) setLoop((s) => ({ ...s, cycle: s.cycle + 1, published: false }));
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!visible) return;
        const id = setTimeout(
            () =>
                setLoop((s) =>
                    s.published
                        ? { ...s, cycle: s.cycle + 1, published: false }
                        : { ...s, published: true, count: s.count + 1 },
                ),
            loop.published ? PUBLISHED_MS : SCHEDULED_MS,
        );
        return () => clearTimeout(id);
    }, [visible, loop]);

    return { ref, visible, ...loop };
};

export default function Hero() {
    const { t } = useTranslation();
    const { ref: liveRef, ...live } = useAutoPublish();
    const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

    const stats = [
        // Same colours as the app's statuses: scheduled red, published green
        { val: 12, label: t("home.hero.mock.scheduled"), dot: "bg-brand-500" },
        { val: 48 + live.count, label: t("home.hero.mock.published"), dot: "bg-emerald-500", live: true },
        { val: 3, label: t("home.hero.mock.accounts") },
        { val: 20, label: t("home.hero.mock.generations") },
    ];

    return (
        <section className="relative overflow-hidden">
            {/* Subtle grid */}
            <div className="absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(0,0,0,0.03)_1px,transparent_1px)] bg-size-[56px_56px] pointer-events-none [mask-image:linear-gradient(to_bottom,black_55%,transparent)]" />

            {/* Soft blue glow */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[560px] bg-[radial-gradient(ellipse_at_center,rgba(65,154,237,0.08)_0%,transparent_70%)] pointer-events-none" />

            {/* Badge and headline across the full width, then the pitch and the product side by side */}
            <div className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-16 lg:pt-20 pb-20">
            <div className="text-center lg:text-left">
                {/* Badge */}
                <div className="rise-in inline-flex items-center gap-2 bg-brand-50 border border-brand-100 text-brand-700 text-sm px-3.5 py-1.5 rounded-full mb-8" style={delay(0)}>
                    <span className="relative flex size-1.5">
                        <span className="absolute inline-flex size-full rounded-full bg-brand-400 opacity-75 motion-safe:animate-ping" />
                        <span className="relative size-1.5 bg-brand-400 rounded-full" />
                    </span>
                    {t("home.hero.badge")}
                </div>

                {/* Headline */}
                <h1 className="rise-in font-serif text-5xl sm:text-6xl lg:text-7xl leading-[1.05] text-slate-900 text-balance" style={delay(90)}>
                    {t("home.hero.title")}
                    <br />
                    <span className="text-brand-500 italic">{t("home.hero.titleAccent")}</span>
                </h1>
            </div>

            <div className="mt-10 lg:mt-12 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-14 lg:gap-12 lg:items-start">
            <div className="text-center lg:text-left">
                {/* Subheadline */}
                <p className="rise-in text-slate-500 max-w-xl mx-auto lg:mx-0 text-lg" style={delay(180)}>
                    {t("home.hero.subtitle", { appName: APP_NAME })}
                </p>

                {/* CTAs */}
                <div className="rise-in mt-8 flex flex-col sm:flex-row sm:flex-wrap items-center justify-center lg:justify-start gap-3" style={delay(260)}>
                    <Link to="/login" className="bg-brand-600 text-white border-[1.5px] border-brand-600 rounded-full font-medium hover:bg-brand-700 hover:border-brand-700 hover:shadow-[0_8px_24px_rgba(65,154,237,0.35)] inline-flex whitespace-nowrap items-center gap-2 text-[15px] px-6 py-3.5 w-full sm:w-auto justify-center transition-all">
                        {t("home.hero.cta")} <ArrowRightIcon className="nudge-arrow size-4" />
                    </Link>
                    <a href="#how-it-works" className="bg-white/60 text-[#333] border-[1.5px] border-black/10 rounded-full font-medium hover:bg-black/5 hover:border-black/20 inline-flex whitespace-nowrap items-center gap-2 text-[15px] px-6 py-3.5 w-full sm:w-auto backdrop-blur justify-center transition-all">
                        {t("home.hero.secondary")}
                    </a>
                </div>

                <p className="rise-in mt-5 text-xs text-slate-500" style={delay(320)}>
                    {t("home.hero.note")}
                </p>
            </div>

            {/* Dashboard mockup: rises in, then leans toward the mouse */}
            <div className="relative">
                {/* A light pool under the product */}
                <div aria-hidden className="absolute -inset-10 -z-10 rounded-[3rem] bg-[radial-gradient(ellipse_at_center,rgba(65,154,237,0.22)_0%,transparent_65%)]" />
                <div className="mock-in">
                    <div
                        ref={liveRef}
                        data-tilt="5"
                        aria-hidden
                        className="tilt-surface rounded-2xl overflow-hidden border border-slate-200 shadow-[0_30px_60px_-30px_rgba(15,23,42,0.35)]"
                    >
                        {/* Browser chrome */}
                        <div className="flex items-center gap-2 px-4 py-3" style={{ background: "#f0f0f0", borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                            <div className="w-3 h-3 rounded-full bg-red-400" />
                            <div className="w-3 h-3 rounded-full bg-amber-400" />
                            <div className="w-3 h-3 rounded-full bg-emerald-400" />
                            <div className="flex-1 mx-4 rounded-md h-5 max-w-xs bg-white/80" />
                        </div>

                        {/* Mock content */}
                        <div className="p-4 sm:p-6 text-left" style={{ background: "#f7f7f7" }}>
                            {/* Stat row */}
                            <div className="grid grid-cols-2 gap-3 mb-5">
                                {stats.map((s) => (
                                    <div key={s.label} className="rounded-xl p-4 bg-white" style={{ border: "1px solid rgba(0,0,0,0.06)" }}>
                                        <div className="text-2xl font-bold text-slate-900 tabular-nums overflow-hidden">
                                            <span key={s.val} className={s.live && live.count > 0 ? "tick-up" : undefined}>
                                                {s.val}
                                            </span>
                                        </div>
                                        <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                                            {s.dot && <span className={`size-1.5 rounded-full ${s.dot}`} />}
                                            {s.label}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* The next post, publishing itself */}
                            <div className="rounded-xl p-4 mb-5 bg-white" style={{ border: "1px solid rgba(0,0,0,0.06)" }}>
                                <div className="flex items-center gap-3">
                                    <div className="flex -space-x-1.5 shrink-0">
                                        {livePlatforms.map((p) => (
                                            <span key={p.id} className="size-7 rounded-full bg-slate-100 ring-2 ring-white flex items-center justify-center">
                                                <p.icon className="size-3.5 text-slate-600" />
                                            </span>
                                        ))}
                                    </div>
                                    <p className="flex-1 min-w-0 text-sm text-slate-700 truncate">{t("home.hero.mock.livePost")}</p>
                                    <span
                                        key={String(live.published)}
                                        className={`pop-in shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                                            live.published ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-700"
                                        }`}
                                    >
                                        {live.published ? <CheckIcon className="size-3.5" /> : <Clock3Icon className="size-3.5" />}
                                        <span className="hidden sm:inline">
                                            {live.published ? t("home.hero.mock.livePublished") : t("home.hero.mock.liveScheduled")}
                                        </span>
                                    </span>
                                </div>
                                <div className="mt-3 h-1 rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                        key={live.cycle}
                                        className={`countdown-bar h-full rounded-full transition-colors duration-300 ${live.published ? "bg-emerald-500" : "bg-brand-500"}`}
                                        style={
                                            {
                                                "--duration": `${SCHEDULED_MS}ms`,
                                                animationPlayState: live.visible ? "running" : "paused",
                                            } as CSSProperties
                                        }
                                    />
                                </div>
                            </div>

                            {/* Activity list */}
                            <div className="rounded-xl p-4 space-y-3 bg-white" style={{ border: "1px solid rgba(0,0,0,0.06)" }}>
                                <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-3">{t("home.hero.mock.activity")}</div>
                                {[
                                    { text: t("home.hero.mock.item1"), time: t("home.hero.mock.item1Time") },
                                    { text: t("home.hero.mock.item2"), time: t("home.hero.mock.item2Time") },
                                    { text: t("home.hero.mock.item3"), time: t("home.hero.mock.item3Time") },
                                ].map((item) => (
                                    <div key={item.text} className="flex items-center gap-3">
                                        <DotIcon className="size-5 text-slate-400" />
                                        <span className="text-sm text-slate-600 flex-1">{item.text}</span>
                                        <span className="text-xs text-slate-400 shrink-0">{item.time}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            </div>
            </div>
        </section>
    );
}
