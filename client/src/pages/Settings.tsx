import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangleIcon, Trash2Icon, XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import api from "../api/axios";
import { useAuth, type Business } from "../context/AuthContext";
import BusinessForm from "../components/BusinessForm";
import { useClearDrafts, useDraft } from "../hooks/useDraft";
import { apiErrorMessage } from "../api/errors";

export default function Settings() {
  const { user, logout, updateUser } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  // Kept through a reload or a lost connection, until it is saved
  const [business, setBusiness] = useDraft<Business>("settings.business", user?.business ?? {});
  const clearDrafts = useClearDrafts();
  const [savingBusiness, setSavingBusiness] = useState(false);

  const saveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBusiness(true);
    try {
      const { data } = await api.patch("/api/auth/me", { business });
      clearDrafts("settings.business");
      updateUser(data);
      toast.success(t("settings.business.saved"));
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
    } finally {
      setSavingBusiness(false);
    }
  };

  const closeModal = () => {
    setConfirming(false);
    setPassword("");
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleting(true);
    try {
      await api.delete("/api/auth/me", { data: { password } });
      logout();
      toast.success(t("settings.delete.done"));
      navigate("/");
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || t("common.unexpectedError"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <h2 className="text-slate-800 mb-4">{t("settings.profile.title")}</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-slate-500">{t("settings.profile.name")}</dt>
          <dd className="text-slate-800">{user?.name}</dd>
          <dt className="text-slate-500">{t("settings.profile.email")}</dt>
          <dd className="text-slate-800">{user?.email}</dd>
        </dl>
      </section>

      <form onSubmit={saveBusiness} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div>
          <h2 className="text-slate-800">{t("settings.business.title")}</h2>
          <p className="text-sm text-slate-500 mt-1">{t("settings.business.description")}</p>
        </div>
        <BusinessForm value={business} onChange={setBusiness} />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingBusiness}
            className="px-4 py-2 rounded-full text-sm text-white bg-brand-600 hover:bg-brand-600 disabled:opacity-60"
          >
            {savingBusiness ? t("settings.business.saving") : t("settings.business.save")}
          </button>
        </div>
      </form>

      <section className="bg-white rounded-2xl border border-red-200 p-6">
        <h2 className="text-red-600 mb-1">{t("settings.delete.title")}</h2>
        <p className="text-sm text-slate-500 mb-4">{t("settings.delete.description")}</p>
        <button
          onClick={() => setConfirming(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm text-white bg-red-600 hover:bg-red-700"
        >
          <Trash2Icon className="size-4" />
          {t("settings.delete.button")}
        </button>
      </section>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur">
          <form
            onSubmit={handleDelete}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-100"
          >
            <div className="flex items-center justify-between px-6 py-4 shadow">
              <h3 id="delete-title" className="text-slate-700 flex items-center gap-2">
                <AlertTriangleIcon className="size-4 text-red-500" />
                {t("settings.delete.confirmTitle")}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label={t("common.close")}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <XIcon className="size-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <p className="text-slate-600">{t("settings.delete.warning")}</p>
              <ul className="list-disc pl-5 text-slate-500 space-y-1">
                <li>{t("settings.delete.items.posts")}</li>
                <li>{t("settings.delete.items.accounts")}</li>
                <li>{t("settings.delete.items.media")}</li>
              </ul>
              <div>
                <label htmlFor="confirm-password" className="block mb-1.5">
                  {t("settings.delete.passwordLabel")}
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  autoFocus
                  className="w-full px-4 py-2.5 bg-slate-50 outline-slate-300 border border-slate-200 rounded-full"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-full text-slate-600 hover:bg-slate-100"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={deleting || !password}
                  className="px-4 py-2 rounded-full text-white bg-red-600 hover:bg-red-700 disabled:opacity-60"
                >
                  {deleting ? t("settings.delete.deleting") : t("settings.delete.confirm")}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
