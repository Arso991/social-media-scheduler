import { useEffect, useState } from "react";
import { PLATFORMS } from "../assets/assets";
import { PlusIcon } from "lucide-react";
import AccountList from "../components/AccountList";
import type { Account } from "../types/types";
import PlatformPickerModal from "../components/PlatformPickerModal";
import FacebookPagePicker from "../components/FacebookPagePicker";
import { toast } from "react-hot-toast";
import api from "../api/axios";
import { useTranslation } from "react-i18next";

const Accounts = () => {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [showPlatformPicker, setshowPlatformPicker] = useState(false);
  // Back from Facebook with several Pages: the user picks one
  const [facebookPages, setFacebookPages] = useState<string | null>(null);
  const { t } = useTranslation();
  const platformName = (id: string) =>
    PLATFORMS.find((p) => p.id === id)?.name || id;

  const fetchAccounts = async (
    isSync = false,
    platform?: string | null,
    successMsg?: string,
  ) => {
    try {
      if (isSync) {
        toast.loading(
          platform
            ? t("accounts.syncing", { platform: platformName(platform) })
            : t("accounts.syncingAll"),
          { id: "sync" },
        );
        await api.get("/api/oauth/sync");
        toast.success(successMsg || t("accounts.synced"), { id: "sync" });
      }

      const { data } = await api.get("/api/accounts");
      setAccounts(data);
    } catch (error) {
      const loginError = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      toast.error(
        loginError.response?.data?.message ||
          loginError.message ||
          t("accounts.loadFailed"),
      );
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connectedPlatform = params.get("connected");
    const connectedUsername = params.get("username");
    const syncNeeded = params.get("sync") === "true";
    const errorMsg = params.get("error");
    const pendingPages = params.get("facebookPages");

    window.history.replaceState({}, document.title, window.location.pathname);

    queueMicrotask(() => {
      if (pendingPages) {
        setFacebookPages(pendingPages);
        fetchAccounts();
      } else if (connectedPlatform) {
        const platform = platformName(connectedPlatform);
        const message = connectedUsername
          ? t("accounts.connectedAs", { platform, handle: connectedUsername })
          : t("accounts.connected", { platform });
        // Accounts connected directly (not through Zernio) need no sync.
        if (params.get("sync") === "false") {
          toast.success(message);
          fetchAccounts();
        } else {
          fetchAccounts(true, connectedPlatform, message);
        }
      } else if (errorMsg) {
        toast.error(t("accounts.connectionFailed", { reason: errorMsg }));
        fetchAccounts();
      } else if (syncNeeded) {
        fetchAccounts(true, null, t("accounts.synced"));
      } else {
        fetchAccounts();
      }
    });
    // Runs once on arrival: it reads and then clears the URL parameters left
    // by the network's redirect, so re-running it would repeat the toasts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connectedIds = accounts.map((a) => a.platform);

  const handleConnect = async (platformId: string) => {
    setConnecting(platformId);
    try {
      const { data } = await api.get(`/api/oauth/${platformId}/url`);
      window.location.href = data.url;
    } catch (error) {
      const loginError = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      toast.error(
        loginError.response?.data?.message ||
          loginError.message ||
          t("accounts.connectFailed", { platform: platformName(platformId) }),
      );
      setConnecting(null);
    }
  };

  const handleDisconnect = async (accountId: string) => {
    try {
      await api.delete(`/api/accounts/${accountId}`);
      toast.success(t("accounts.disconnected"));
      await fetchAccounts();
    } catch (error) {
      const loginError = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      toast.error(
        loginError.response?.data?.message ||
          loginError.message ||
          t("accounts.disconnectFailed"),
      );
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <div
        className="flex flex-col sm:flex-row items-start sm:items-center justify-between
      gap-4 text-sm"
      >
        <div>
          <h2 className="text-xl text-slate-900">{t("accounts.title")}</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {t("accounts.count", {
              connected: new Set(connectedIds).size,
              total: PLATFORMS.length,
            })}
          </p>
        </div>
        <button
          onClick={() => setshowPlatformPicker(true)}
          className="flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-600 text-white 
        rounded-full font-medium transition-all w-full sm:w-auto justify-center"
        >
          <PlusIcon className="size-4" /> {t("accounts.connect")}
        </button>
      </div>
      {/* Platform picker modal */}
      {showPlatformPicker && (
        <PlatformPickerModal
          connectedIds={connectedIds}
          connecting={connecting}
          onClose={() => setshowPlatformPicker(false)}
          onConnect={handleConnect}
        />
      )}

      {facebookPages && (
        <FacebookPagePicker
          pendingId={facebookPages}
          onClose={() => setFacebookPages(null)}
          onConnected={(account) => {
            setFacebookPages(null);
            toast.success(t("accounts.connectedAs", { platform: platformName("facebook"), handle: account.handle }));
            fetchAccounts();
          }}
        />
      )}

      {/* Connected accounts list */}
      <AccountList accounts={accounts} onDisconnect={handleDisconnect} />
    </div>
  );
};

export default Accounts;
