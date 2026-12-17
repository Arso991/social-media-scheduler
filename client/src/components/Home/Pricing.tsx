import { ArrowRightIcon, CheckIcon, CircleCheckBigIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { APP_NAME } from "../../config/brand";

// Only the beta is open; the paid plans are announced without a price until
// it is decided.
const plans = [
    { key: "beta", available: true },
    { key: "pro", available: false },
    { key: "agency", available: false },
];

export default function Pricing() {
    const { t } = useTranslation();
    return (
        <section id="pricing" className="py-24">
            <div className="max-w-6xl mx-auto px-4 sm:px-6">
                <div className="text-center mb-16">
                    <div className="mb-6 inline-flex items-center gap-1.5 bg-brand-500/10 border border-brand-500/15 text-brand-700 text-[11px] font-medium tracking-[0.06em] uppercase px-3.5 py-1.5 rounded-full">
                        <CircleCheckBigIcon className="size-3" />
                        {t("home.pricing.badge")}
                    </div>
                    <h2 className="font-serif font-medium text-4xl sm:text-5xl leading-tight text-slate-900">
                        {t("home.pricing.title")}
                        <br />
                        <span className="text-brand-500 italic">{t("home.pricing.titleAccent")}</span>
                    </h2>
                    <p className="mt-5 text-slate-500 max-w-md mx-auto">{t("home.pricing.subtitle")}</p>
                </div>

                {/* The open offer leads; the coming ones wait, smaller, beside it */}
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-stretch">
                    {(() => {
                        const features = t("home.pricing.beta.features", { returnObjects: true }) as string[];
                        return (
                            <div data-spotlight className="spotlight-card lg:col-span-3 rounded-3xl border border-brand-600 bg-brand-600 text-white p-8 sm:p-10 flex flex-col gap-8 shadow-[0_30px_60px_-30px_rgba(21,124,208,0.6)] overflow-hidden">
                                <div aria-hidden className="absolute -top-24 -right-24 size-72 rounded-full -z-10 bg-[radial-gradient(circle,rgba(255,255,255,0.22)_0%,transparent_65%)]" />
                                <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div>
                                        <div className="text-sm font-semibold">{t("home.pricing.beta.name")}</div>
                                        <div className="text-5xl font-bold mt-1">{t("home.pricing.beta.price")}</div>
                                    </div>
                                    <span className="text-xs font-bold px-3.5 py-1.5 rounded-full bg-white text-brand-700">{t("home.pricing.popular")}</span>
                                </div>
                                <p className="max-w-md leading-relaxed">{t("home.pricing.beta.description", { appName: APP_NAME })}</p>
                                <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-3">
                                    {features.map((f) => (
                                        <li key={f} className="flex items-center gap-2.5 text-sm">
                                            <span className="size-5 rounded-full flex items-center justify-center shrink-0 bg-white/20">
                                                <CheckIcon className="size-3 text-white" />
                                            </span>
                                            {f}
                                        </li>
                                    ))}
                                </ul>
                                <Link to="/login" className="mt-auto self-start inline-flex items-center gap-2 font-semibold text-sm px-7 py-3.5 rounded-full bg-white text-brand-700 hover:bg-brand-50">
                                    {t("home.pricing.beta.cta")} <ArrowRightIcon className="nudge-arrow size-4" />
                                </Link>
                            </div>
                        );
                    })()}

                    <div className="lg:col-span-2 grid gap-5">
                        {plans
                            .filter((p) => !p.available)
                            .map(({ key }) => {
                                const features = t(`home.pricing.${key}.features`, { returnObjects: true }) as string[];
                                return (
                                    <div key={key} data-spotlight className="spotlight-card rounded-3xl border border-slate-200 bg-white p-6 flex flex-col gap-4">
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="font-semibold text-brand-700">{t(`home.pricing.${key}.name`)}</div>
                                            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-500">{t("home.pricing.soon")}</span>
                                        </div>
                                        <p className="text-sm text-slate-500 leading-relaxed">{t(`home.pricing.${key}.description`, { appName: APP_NAME })}</p>
                                        <ul className="flex flex-wrap gap-2">
                                            {features.map((f) => (
                                                <li key={f} className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-full px-2.5 py-1">
                                                    {f}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                );
                            })}
                    </div>
                </div>
            </div>
        </section>
    );
}
