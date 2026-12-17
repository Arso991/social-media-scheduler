import { useEffect, useState } from "react";
import { FlagIcon, XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import api from "../api/axios";
import { apiErrorMessage } from "../api/errors";
import type { Account } from "../types/types";

type Page = { id: string; name: string; picture?: string };

interface FacebookPagePickerProps {
  // Left by the server after Facebook's consent screen, when the user manages several Pages
  pendingId: string;
  onConnected: (account: Account) => void;
  onClose: () => void;
}

const FacebookPagePicker = ({ pendingId, onConnected, onClose }: FacebookPagePickerProps) => {
  const { t } = useTranslation();
  const [pages, setPages] = useState<Page[] | null>(null);
  const [choosing, setChoosing] = useState<string | null>(null);

  useEffect(() => {
    api
      .get(`/api/oauth/facebook/pages/${pendingId}`)
      .then(({ data }) => setPages(data))
      .catch((error) => {
        toast.error(apiErrorMessage(error, t("common.unexpectedError")));
        onClose();
      });
    // Runs once: the choice is made for the Pages listed on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingId]);

  const choose = async (page: Page) => {
    setChoosing(page.id);
    try {
      const { data } = await api.post(`/api/oauth/facebook/pages/${pendingId}`, { pageId: page.id });
      onConnected(data);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("common.unexpectedError")));
      setChoosing(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur h-full">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="facebook-pages-title"
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-100 max-h-full overflow-y-auto"
      >
        <div className="flex items-center justify-between px-6 py-4 shadow">
          <h3 id="facebook-pages-title" className="text-slate-700">
            {t("accounts.facebookPages.title")}
          </h3>
          <button
            onClick={onClose}
            aria-label={t("common.close")}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-500 transition-colors"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-500">{t("accounts.facebookPages.intro")}</p>
          {pages === null ? (
            <p className="text-sm text-slate-400">{t("accounts.facebookPages.loading")}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {pages.map((page) => (
                <button
                  key={page.id}
                  onClick={() => choose(page)}
                  disabled={choosing !== null}
                  className={`flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 text-left transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:cursor-default ${
                    choosing === page.id ? "opacity-60" : ""
                  }`}
                >
                  {page.picture ? (
                    <img src={page.picture} alt="" className="size-9 rounded-lg object-cover shrink-0" />
                  ) : (
                    <span className="size-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                      <FlagIcon className="size-4 text-slate-400" />
                    </span>
                  )}
                  <span className="flex-1 min-w-0 truncate text-sm text-slate-800">{page.name}</span>
                  {choosing === page.id && (
                    <span className="size-4 border-2 border-brand-600 border-t-transparent rounded-full animate-spin shrink-0" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FacebookPagePicker;
