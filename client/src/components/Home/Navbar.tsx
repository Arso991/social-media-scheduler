import { Link } from "react-router-dom";
import { ArrowRightIcon } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { APP_NAME } from "../../config/brand";
import { useTranslation } from "react-i18next";

export default function Navbar() {
  const { user } = useAuth();
  const { t } = useTranslation();

  return (
    <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-lg border-b border-slate-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link
          to="/"
          onClick={() => scrollTo(0, 0)}
          className="flex items-center gap-2 "
        >
          <img src="/logo.svg" alt="" className="size-7" />
          <span className="text-xl lg:text-2xl font-medium font-serif text-slate-800">
            {APP_NAME}
          </span>
        </Link>
        <div className="hidden md:flex items-center gap-8 text-sm text-slate-500">
          <a href="/#features" className="hover:text-slate-900">
            {t("home.nav.features")}
          </a>
          <a href="/#how-it-works" className="hover:text-slate-900">
            {t("home.nav.howItWorks")}
          </a>
          <a href="/#pricing" className="hover:text-slate-900">
            {t("home.nav.pricing")}
          </a>
        </div>

        {user ? (
          <Link
            to="/dashboard"
            className="flex items-center gap-1.5 text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-full shadow-sm hover:shadow-brand-200 hover:shadow-md"
          >
            {t("home.nav.dashboard")} <ArrowRightIcon className="nudge-arrow size-3.5" />
          </Link>
        ) : (
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="text-sm text-slate-600 hover:text-slate-900 hidden sm:block"
            >
              {t("home.nav.signIn")}
            </Link>
            <Link
              to="/login"
              className="flex items-center gap-1.5 text-sm bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-full shadow-sm hover:shadow-brand-200 hover:shadow-md"
            >
              {t("home.nav.getStarted")} <ArrowRightIcon className="nudge-arrow size-3.5" />
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
}
