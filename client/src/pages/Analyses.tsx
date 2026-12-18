import { NavLink, Outlet } from "react-router-dom";
import { useTranslation } from "react-i18next";

const TABS = [
  { to: "/analyses", key: "veille", end: true },
  { to: "/analyses/statistiques", key: "stats", end: false },
] as const;

// The week's veille and the statistics, one tab each
const Analyses = () => {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h2 className="text-2xl text-slate-900">{t("analyses.title")}</h2>
        <nav aria-label={t("analyses.tabs.label")} className="inline-flex rounded-full bg-slate-100 p-1">
          {TABS.map((tab) => (
            <NavLink
              key={tab.key}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `px-4 py-1.5 rounded-full text-sm transition-colors ${
                  isActive ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`
              }
            >
              {t(`analyses.tabs.${tab.key}`)}
            </NavLink>
          ))}
        </nav>
      </div>
      <Outlet />
    </div>
  );
};

export default Analyses;
