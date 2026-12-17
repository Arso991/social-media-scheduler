import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel: string;
  // "danger" for what cannot be undone or cuts something off
  tone?: "danger" | "default";
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

// One confirmation dialog for the whole app: `if (await confirm({...})) doIt()`
export const ConfirmProvider = ({ children }: { children: React.ReactNode }) => {
  const [pending, setPending] = useState<Pending | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  const close = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && <ConfirmDialog {...pending} onClose={close} />}
    </ConfirmContext.Provider>
  );
};

const ConfirmDialog = ({
  title,
  message,
  confirmLabel,
  tone = "default",
  onClose,
}: ConfirmOptions & { onClose: (ok: boolean) => void }) => {
  const { t } = useTranslation();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // The safe choice has the focus: Enter alone never confirms by accident
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      previous?.focus?.();
    };
  }, [onClose]);

  const danger = tone === "danger";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
      onClick={() => onClose(false)}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={message ? "confirm-message" : undefined}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-sm border border-slate-100 p-6"
      >
        <div className="flex items-start gap-3">
          {danger && (
            <div className="size-10 shrink-0 rounded-full bg-red-50 flex items-center justify-center">
              <AlertTriangleIcon className="size-5 text-red-500" aria-hidden />
            </div>
          )}
          <div>
            <h2 id="confirm-title" className="text-slate-800">
              {title}
            </h2>
            {message && (
              <p id="confirm-message" className="text-sm text-slate-500 mt-1.5 leading-relaxed">
                {message}
              </p>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button
            ref={cancelRef}
            onClick={() => onClose(false)}
            className="px-4 py-2 rounded-full text-sm text-slate-600 hover:bg-slate-100"
          >
            {t("common.cancel")}
          </button>
          <button
            onClick={() => onClose(true)}
            className={`px-4 py-2 rounded-full text-sm text-white ${
              danger ? "bg-red-600 hover:bg-red-700" : "bg-slate-900 hover:bg-slate-800"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useConfirm = () => {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return confirm;
};
