import { useState } from "react";
import Sidebar from "./Sidebar";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { ArrowRightIcon, MenuIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { APP_NAME } from "../config/brand";
import { useTranslation } from "react-i18next";

const pageTitleKeys: Record<string, string> = {
  "/dashboard": "layout.titles.dashboard",
  "/accounts": "layout.titles.accounts",
  "/schedule": "layout.titles.schedule",
  "/calendar": "layout.titles.calendar",
  "/analyses": "layout.titles.analyses",
  "/campaigns": "layout.titles.campaigns",
  "/ai-composer": "layout.titles.composer",
  "/settings": "layout.titles.settings",
};

const Layout = () => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();
  // "/campaigns/123" takes the title of "/campaigns"
  const section = location.pathname.match(/^\/[^/]*/)?.[0] ?? "";
  const titleKey = pageTitleKeys[location.pathname] ?? pageTitleKeys[section];
  const title = titleKey ? t(titleKey) : APP_NAME;
  const [isMobileMenu, setIsMobileMenu] = useState(false);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="size-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // A new account goes through onboarding first. /accounts stays open: that
  // is where a network sends the user back after connecting.
  const onboarding = user?.onboardingDone === false;
  if (onboarding && location.pathname !== "/accounts") {
    return <Navigate to="/welcome" replace />;
  }

  return (
    <div className="flex h-screen bg-slate-50">
      {/* Mobile Overlay */}
      {isMobileMenu && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 md:hidden"
          onClick={() => setIsMobileMenu(false)}
        />
      )}

      <Sidebar isOpen={isMobileMenu} setIsOpen={setIsMobileMenu} />
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center px-4 md:px-8 gap-4">
          <button
            className="md:hidden p-2 -ml-2 text-slate-500"
            aria-label={t("nav.openMenu")}
            onClick={() => setIsMobileMenu(true)}
          >
            <MenuIcon className="size-6" />
          </button>
          <h1 className="text-lg text-slate-900">{title}</h1>
        </header>
        {/* relative: absolute descendants (sr-only texts) stay inside the scroll area
            instead of lengthening the whole page, which scrolled the sidebar too */}
        <main className="relative flex-1 overflow-auto p-4 sm:p-6 md:p-8 xl:p-12">
          {onboarding && (
            <Link
              to="/welcome?step=3"
              className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-700 hover:bg-brand-100"
            >
              {t("welcome.resume")}
              <ArrowRightIcon className="size-4 shrink-0" />
            </Link>
          )}
          {/* Keyed by page: each page rises in softly when you arrive on it */}
          <div key={location.pathname} className="page-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
