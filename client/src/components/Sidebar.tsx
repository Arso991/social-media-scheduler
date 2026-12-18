import {
  CalendarDaysIcon,
  CalendarIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MegaphoneIcon,
  BarChart3Icon,
  SettingsIcon,
  UsersIcon,
  Wand2Icon,
} from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { APP_NAME } from "../config/brand";
import { useTranslation } from "react-i18next";
import { useConfirm } from "../context/ConfirmContext";

const Sidebar = ({
  isOpen,
  setIsOpen,
}: {
  isOpen: boolean;
  setIsOpen: (val: boolean) => void;
}) => {
  const { logout, user } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();
  const confirm = useConfirm();

  const handleSignOut = async () => {
    const ok = await confirm({
      title: t("nav.signOutConfirm.title", { appName: APP_NAME }),
      message: t("nav.signOutConfirm.message"),
      confirmLabel: t("nav.signOut"),
    });
    if (ok) logout();
  };
  const navItems = [
    { name: t("nav.dashboard"), icon: LayoutDashboardIcon, path: "/dashboard" },
    { name: t("nav.accounts"), icon: UsersIcon, path: "/accounts" },
    { name: t("nav.scheduler"), icon: CalendarIcon, path: "/schedule" },
    { name: t("nav.calendar"), icon: CalendarDaysIcon, path: "/calendar" },
    { name: t("nav.analyses"), icon: BarChart3Icon, path: "/analyses" },
    { name: t("nav.campaigns"), icon: MegaphoneIcon, path: "/campaigns" },
    { name: t("nav.composer"), icon: Wand2Icon, path: "/ai-composer" },
    { name: t("nav.settings"), icon: SettingsIcon, path: "/settings" },
  ];

  return (
    <div
      className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex 
        flex-col h-full transform transition-transform duration-200 ease-in-out md:relative 
        md:translate-x-0 ${isOpen ? "translate-x-0" : "-translate-x-full"}`}
    >
      {/* Logo */}
      <div className="p-6 pb-4">
        <div className="text-xl tracking-tight text-slate-800 flex items-center gap-1.5">
          <img src="/logo.svg" alt="" className="size-6" />
          {APP_NAME}
        </div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-3 pt-4 space-y-1">
        {navItems.map((item, key) => {
          const isActive =
            location.pathname === item.path ||
            location.pathname.startsWith(`${item.path}/`);

          return (
            <NavLink
              key={key}
              to={item.path}
              end={item.path === "/dashboard"}
              onClick={() => setIsOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-all duration-150 border 
                ${
                  isActive
                    ? "bg-brand-50 text-brand-600 border-brand-100"
                    : "text-slate-500 hover:bg-slate-50 border-transparent hover:text-slate-700"
                }`}
            >
              <item.icon
                className={`size-4.5 shrink-0 ${isActive ? "text-brand-600" : "text-slate-500"}`}
              />
              {item.name}
              {isActive && (
                <span className="ml-auto w-1.25 h-5 rounded-full bg-brand-500" />
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* User footer */}
      <div className="p-4 border-t border-slate-100">
        <div className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 transition-colors">
          <div
            className="size-8 rounded-full bg-brand-600 flex items-center
          justify-center text-white text-sm font-medium shrink-0"
          >
            {user?.name?.charAt(0).toUpperCase() || "?"}
          </div>

          <div className="flex-1 min-w-0">
            <div className="text-sm text-slate-800 truncate">{user?.name}</div>
            <div className="text-xs text-slate-400 truncate">{user?.email}</div>
          </div>
        </div>

        <button
          onClick={handleSignOut}
          className="mt-1 flex items-center gap-2 px-3 py-2 w-full rounded-lg text-sm text-slate-500
           hover:bg-red-50 hover:text-red-500 transition-all duration-150"
        >
          <LogOutIcon className="size-4" />
          {t("nav.signOut")}
        </button>
      </div>
    </div>
  );
};

export default Sidebar;