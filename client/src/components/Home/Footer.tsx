import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { APP_NAME, LEGAL_ROUTES } from "../../config/brand";

const productLinks = [
    { key: "home.nav.features", href: "/#features" },
    { key: "home.nav.howItWorks", href: "/#how-it-works" },
    { key: "home.nav.pricing", href: "/#pricing" },
];

const legalLinks = [
    { key: "home.footer.privacy", to: LEGAL_ROUTES.privacy },
    { key: "home.footer.terms", to: LEGAL_ROUTES.terms },
    { key: "home.footer.dataDeletion", to: LEGAL_ROUTES.dataDeletion },
];

export default function Footer() {
    const { t } = useTranslation();
    return (
        <footer style={{ background: "#fafafa", borderTop: "1px solid rgba(0,0,0,0.07)" }}>
            <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
                    {/* Brand */}
                    <div className="lg:col-span-2">
                        <Link to="/" onClick={() => scrollTo(0, 0)} className="inline-flex items-center gap-2 mb-5">
                            <img src="/logo.svg" alt="" className="size-6" />
                            <span className="font-medium font-serif text-xl text-slate-800">{APP_NAME}</span>
                        </Link>
                        <p className="text-sm text-slate-500 leading-relaxed max-w-xs">{t("home.footer.tagline")}</p>
                    </div>

                    <div>
                        <div className="text-xs font-semibold uppercase tracking-widest mb-5 text-slate-600">{t("home.footer.product")}</div>
                        <ul className="space-y-1">
                            {productLinks.map((link) => (
                                <li key={link.href}>
                                    <a href={link.href} className="text-sm text-slate-500 hover:text-slate-900">
                                        {t(link.key)}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div>
                        <div className="text-xs font-semibold uppercase tracking-widest mb-5 text-slate-600">{t("home.footer.legal")}</div>
                        <ul className="space-y-1">
                            {legalLinks.map((link) => (
                                <li key={link.to}>
                                    <Link to={link.to} onClick={() => scrollTo(0, 0)} className="text-sm text-slate-500 hover:text-slate-900">
                                        {t(link.key)}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Bottom bar */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8" style={{ borderTop: "1px solid rgba(0,0,0,0.07)" }}>
                    <p className="text-xs text-slate-500">{t("home.footer.rights", { year: new Date().getFullYear(), appName: APP_NAME })}</p>
                    <Link to="/login" className="text-xs text-slate-500 hover:text-slate-700">
                        {t("home.footer.signIn")}
                    </Link>
                </div>
            </div>
        </footer>
    );
}
