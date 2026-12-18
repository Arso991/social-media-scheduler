import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

interface ImagePreviewProps {
  src: string;
  video?: boolean;
  onClose: () => void;
}

// The picture in large, above everything. Escape closes it alone, never the
// window it was opened from.
const ImagePreview = ({ src, video, onClose }: ImagePreviewProps) => {
  const { t } = useTranslation();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      previous?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("images.preview")}
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-10 bg-slate-950/85 backdrop-blur-sm"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <button
        ref={closeRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label={t("images.closePreview")}
        className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
      >
        <XIcon className="size-6" />
      </button>
      {video ? (
        <video
          src={src}
          controls
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full rounded-lg shadow-2xl"
        />
      ) : (
        <img
          src={src}
          alt={t("images.current")}
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full rounded-lg shadow-2xl object-contain"
        />
      )}
    </div>,
    document.body,
  );
};

export default ImagePreview;
