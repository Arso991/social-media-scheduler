import type { CSSProperties } from "react";
import { CheckCircleIcon, PenLineIcon, PlugIcon, SendIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useReveal } from "../../hooks/useReveal";

const steps = [
    { key: "step1", icon: PlugIcon },
    { key: "step2", icon: PenLineIcon },
    { key: "step3", icon: SendIcon },
];

// Three steps side by side on a computer, one under the other on a phone,
// joined by a thread that draws itself when they come into view.
export default function HowItWorks() {
    const { t } = useTranslation();
    const list = useReveal<HTMLOListElement>();
    return (
        <section id="how-it-works" className="py-24">
            <div className="max-w-6xl mx-auto px-4 sm:px-6">
                <div className="text-center mb-16">
                    <div className="mb-6 inline-flex items-center gap-1.5 bg-brand-500/10 border border-brand-500/15 text-brand-700 text-[11px] font-medium tracking-[0.06em] uppercase px-3.5 py-1.5 rounded-full">
                        <CheckCircleIcon className="size-3" />
                        {t("home.howItWorks.badge")}
                    </div>
                    <h2 className="font-serif font-medium text-4xl sm:text-5xl leading-tight text-slate-900">
                        {t("home.howItWorks.title")} <span className="text-brand-500 italic">{t("home.howItWorks.titleAccent")}</span>
                    </h2>
                    <p className="mt-5 text-slate-500 max-w-lg mx-auto leading-relaxed">{t("home.howItWorks.subtitle")}</p>
                </div>

                <ol ref={list} className="relative grid gap-10 md:grid-cols-3 md:gap-8">
                    {/* The thread: vertical on phones, horizontal from tablets up */}
                    <li aria-hidden className="steps-line md:hidden absolute left-6 top-6 bottom-6 w-px bg-brand-200" />
                    <li aria-hidden className="steps-line-x hidden md:block absolute top-6 left-[16.66%] right-[16.66%] h-px bg-brand-200" />
                    {steps.map(({ key, icon: Icon }, i) => (
                        <li
                            key={key}
                            className="relative flex md:flex-col md:items-center md:text-center gap-5 md:gap-4"
                            style={{ "--i": i + 1 } as CSSProperties}
                        >
                            <div className="relative shrink-0 size-12 rounded-2xl bg-brand-600 shadow-[0_8px_20px_-8px_rgba(21,124,208,0.6)] flex items-center justify-center text-white">
                                <Icon className="size-5" aria-hidden />
                                <span className="absolute -top-2 -right-2 size-5 rounded-full bg-white border border-brand-200 text-[11px] text-brand-700 flex items-center justify-center tabular-nums">
                                    {i + 1}
                                </span>
                            </div>
                            <div className="pt-1 md:pt-0 md:max-w-xs">
                                <h3 className="text-slate-900 mb-1.5 text-lg">{t(`home.howItWorks.${key}.title`)}</h3>
                                <p className="text-slate-500 text-sm leading-relaxed">{t(`home.howItWorks.${key}.description`)}</p>
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}
