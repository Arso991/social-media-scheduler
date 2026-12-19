import { BarChart3Icon, CalendarDaysIcon, CheckIcon, Clock3Icon, ImageIcon, LayersIcon, MegaphoneIcon, NewspaperIcon, Share2Icon, Wand2Icon, ZapIcon } from "lucide-react";
import { PLATFORMS } from "../../assets/assets";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { useReveal } from "../../hooks/useReveal";
import { APP_NAME } from "../../config/brand";

// "publishing" is the promise of the product: it gets the big card. With 8
// small ones, every row of the 3-column grid is full.
const features = [
    { icon: ZapIcon, key: "publishing" },
    { icon: Wand2Icon, key: "ai" },
    { icon: LayersIcon, key: "variants" },
    { icon: ImageIcon, key: "images" },
    { icon: CalendarDaysIcon, key: "calendar" },
    { icon: MegaphoneIcon, key: "campaigns" },
    { icon: NewspaperIcon, key: "veille" },
    { icon: BarChart3Icon, key: "stats" },
    { icon: Share2Icon, key: "multiPlatform" },
];

// The big card's picture: a week where posts go out on their own.
// Day names come from the browser in the page's language.
const week = [
    { day: 0, time: "09:00", platform: "linkedin", done: true },
    { day: 1, time: "12:30", platform: "facebook", done: true },
    { day: 3, time: "18:00", platform: "instagram", done: false },
    { day: 5, time: "10:00", platform: "facebook", done: false },
];

const WeekPicture = () => {
    const { i18n } = useTranslation();
    // A Monday, to get the week's day names in order
    const names = Array.from({ length: 7 }, (_, i) =>
        new Date(2026, 0, 5 + i).toLocaleDateString(i18n.language, { weekday: "short" }).replace(".", ""),
    );
    return (
        <div aria-hidden className="mt-8 grid grid-cols-7 gap-1.5 sm:gap-2">
            {names.map((name, i) => {
                const post = week.find((w) => w.day === i);
                const Icon = post && PLATFORMS.find((p) => p.id === post.platform)?.icon;
                return (
                    <div key={name} className="flex flex-col gap-2">
                        <span className="text-[11px] text-slate-400 text-center capitalize">{name}</span>
                        <div className="h-24 sm:h-28 rounded-xl border border-slate-100 bg-slate-50/80 p-1 flex flex-col justify-start">
                            {post && Icon && (
                                <div
                                    className={`week-chip rounded-lg px-1.5 py-1.5 flex flex-col items-center gap-1 ${
                                        post.done ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-700"
                                    }`}
                                    style={{ "--i": i } as CSSProperties}
                                >
                                    <Icon className="size-3.5" />
                                    <span className="text-[10px] tabular-nums">{post.time}</span>
                                    {post.done ? <CheckIcon className="size-3" /> : <Clock3Icon className="size-3" />}
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

export default function Features() {
    const { t } = useTranslation();
    const grid = useReveal<HTMLDivElement>();
    return (
        <section id="features" className="py-24 bg-slate-50/60">
            <div className="max-w-6xl mx-auto px-4 sm:px-6">
                <div className="text-center mb-16">
                    <div className="mb-6 inline-flex items-center gap-1.5 bg-brand-500/10 border border-brand-500/15 text-brand-700 text-[11px] font-medium tracking-[0.06em] uppercase px-3.5 py-1.5 rounded-full">
                        <ZapIcon className="size-3" />
                        {t("home.features.badge")}
                    </div>
                    <h2 className="font-serif text-4xl sm:text-5xl font-medium leading-tight text-slate-900">
                        {t("home.features.title")}
                        <br />
                        <span className="text-brand-500 italic">{t("home.features.titleAccent")}</span>
                    </h2>
                    <p className="mt-5 text-slate-500 max-w-xl mx-auto leading-relaxed">{t("home.features.subtitle", { appName: APP_NAME })}</p>
                </div>

                {/* Bento: the promise takes two columns and two rows */}
                <div ref={grid} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {features.map((f, i) => {
                        const big = i === 0;
                        return (
                            <div
                                key={f.key}
                                data-spotlight
                                style={{ "--i": i } as CSSProperties}
                                className={`spotlight-card bg-white rounded-2xl border border-slate-100 hover:border-slate-200 ${
                                    big ? "sm:col-span-2 lg:row-span-2 p-7 sm:p-8 flex flex-col" : "p-6"
                                }`}
                            >
                                <div className={`card-icon rounded-xl flex items-center justify-center mb-4 bg-brand-50 text-brand-600 ${big ? "size-12" : "size-10"}`}>
                                    <f.icon className={big ? "size-6" : "size-5"} />
                                </div>
                                <h3 className={`text-slate-900 mb-2 ${big ? "font-serif text-2xl sm:text-3xl" : ""}`}>{t(`home.features.${f.key}.title`)}</h3>
                                <p className={`text-slate-500 leading-relaxed ${big ? "max-w-md" : "text-sm"}`}>{t(`home.features.${f.key}.description`)}</p>
                                {big && <WeekPicture />}
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
