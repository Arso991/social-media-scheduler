import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRightIcon, Loader2Icon, NewspaperIcon } from "lucide-react";
import { SEEN_KEY, useVeille } from "../../hooks/useVeille";

// The dashboard's glimpse of the week's veille: the sector news and a way in
const SectorNewsCard = () => {
  const { t, i18n } = useTranslation();
  const { status, veille } = useVeille();
  if (status === "loading") return null;

  const card = "bg-white rounded-2xl border border-slate-200 p-5 sm:p-6";

  if (status === "noBusiness") {
    return (
      <section className={`${card} flex flex-wrap items-center gap-4`}>
        <p className="flex-1 min-w-60 text-sm text-slate-600">{t("veille.news.noBusiness")}</p>
        <Link
          to="/settings"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 hover:border-brand-300 hover:text-brand-700 text-slate-700 text-sm px-4 py-2 transition-colors"
        >
          {t("veille.news.describe")}
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
      </section>
    );
  }

  if (!veille) {
    return (
      <section className={card}>
        {status === "pending" ? (
          <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2Icon className="size-4 animate-spin text-brand-600" aria-hidden="true" />
            {t("veille.news.preparing")}
          </p>
        ) : (
          <p className="text-sm text-slate-600">{t("veille.news.later")}</p>
        )}
      </section>
    );
  }

  const isNew = localStorage.getItem(SEEN_KEY) !== veille.week;
  const week = new Date(veille.week).toLocaleDateString(i18n.language, { day: "numeric", month: "long" });
  const text = veille.webMissing || !veille.summary ? veille.tips[0] : veille.summary;

  return (
    <section aria-labelledby="sector-news" className={`${card} flex flex-col sm:flex-row sm:items-center gap-4`}>
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <NewspaperIcon className="size-4 text-brand-600" aria-hidden="true" />
          <h3 id="sector-news" className="text-slate-900">
            {t("veille.news.title")}
          </h3>
          <span className="text-xs text-slate-500">{t("veille.news.week", { date: week })}</span>
          {isNew && <span className="rounded-full bg-brand-50 text-brand-700 text-xs px-2 py-0.5">{t("veille.news.new")}</span>}
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">{text}</p>
      </div>
      <Link
        to="/analyses"
        className="self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-sm px-4 py-2.5 transition-colors"
      >
        {t("veille.news.open")}
        <ArrowRightIcon className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
};

export default SectorNewsCard;
