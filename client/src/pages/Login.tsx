import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  MailIcon,
  LockIcon,
  ArrowRightIcon,
  User2Icon,
  EyeIcon,
  EyeOffIcon,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";
import { APP_NAME, LEGAL_ROUTES } from "../config/brand";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";

export default function Login() {
  const [loginState, setLoginState] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login, user } = useAuth();
  const { t } = useTranslation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post(
        `/api/auth/${loginState ? "login" : "register"}`,
        { name, email, password },
      );
      // The API answers { data: user, token }
      login(data.data, data.token);
      navigate("/");
    } catch (error) {
      const loginError = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      toast.error(
        loginError.response?.data?.message ||
          loginError.message ||
          t("common.unexpectedError"),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) navigate("/dashboard");
  }, [user, navigate]);

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="relative w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-sm p-8">
          <div className="flex flex-col items-center mb-8">
            <Link to="/" className="flex items-center gap-2">
              <img src="/logo.svg" alt="" className="size-6.5" />
              <h1 className="text-2xl">{APP_NAME}</h1>
            </Link>
            <p className="text-slate-500 text-sm mt-1">
              {loginState ? t("login.subtitleSignIn") : t("login.subtitleSignUp")}
            </p>
          </div>
          <form onSubmit={handleSubmit} className="space-y-5 text-sm">
            {!loginState && (
              <div>
                <label htmlFor="name" className="block mb-1.5">{t("login.name")}</label>
                <div className="relative">
                  <User2Icon className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="name"
                    type="text"
                    required
                    placeholder={t("login.namePlaceholder")}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 outline-slate-300 border border-slate-200 rounded-full"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </div>
            )}
            <div>
              <label htmlFor="email" className="block mb-1.5">{t("login.email")}</label>
              <div className="relative">
                <MailIcon className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  required
                  placeholder={t("login.emailPlaceholder")}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 outline-slate-300 border border-slate-200 rounded-full"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label htmlFor="password" className="block mb-1.5">{t("login.password")}</label>
              <div className="relative">
                <LockIcon className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete={loginState ? "current-password" : "new-password"}
                  placeholder="********"
                  className="w-full pl-10 pr-11 py-2.5 bg-slate-50 outline-slate-300 border border-slate-200 rounded-full"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
                  aria-pressed={showPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-linear-to-r from-brand-600 to-brand-500 text-white rounded-full text-sm transition-all disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? (
                t("login.submitting")
              ) : (
                <>
                  {loginState ? t("login.signIn") : t("login.signUp")}{" "}
                  <ArrowRightIcon className="size-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-slate-500">
            {loginState ? (
              <>
                {t("login.noAccount")}{" "}
                <button
                  onClick={() => setLoginState(false)}
                  className="text-brand-600 hover:text-brand-700"
                >
                  {t("login.createOne")}
                </button>
              </>
            ) : (
              <>
                {t("login.haveAccount")}{" "}
                <button
                  onClick={() => setLoginState(true)}
                  className="text-brand-600 hover:text-brand-700"
                >
                  {t("login.signIn")}
                </button>
              </>
            )}
          </div>

          {!loginState && (
            <p className="mt-4 text-center text-xs text-slate-400">
              <Trans
                i18nKey="login.legalNotice"
                components={{
                  terms: <Link to={LEGAL_ROUTES.terms} className="underline" />,
                  privacy: <Link to={LEGAL_ROUTES.privacy} className="underline" />,
                }}
              />
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
