import { useState } from "react";
import { ImagePlusIcon, RefreshCwIcon, Trash2Icon, ZoomInIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import ImagePicker, { type PickedImage } from "./ImagePicker";
import ImagePreview from "./ImagePreview";

interface MediaFieldProps {
  mediaUrl?: string | null;
  mediaType?: string | null;
  onChange: (image: PickedImage | null) => void;
  // Starting points for the picker, when the AI suggested some
  query?: string;
  prompt?: string;
}

// The post's picture: shown, replaced from the picker, or removed
const MediaField = ({ mediaUrl, mediaType, onChange, query, prompt }: MediaFieldProps) => {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  return (
    <div>
      {mediaUrl ? (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setPreviewing(true)}
            aria-label={t("images.enlarge")}
            title={t("images.enlarge")}
            className="group/preview relative shrink-0 size-20 rounded-md overflow-hidden bg-slate-100 focus-visible:ring-2 focus-visible:ring-brand-500 outline-none"
          >
            {mediaType === "video" ? (
              <video src={mediaUrl} className="size-full object-cover" muted />
            ) : (
              <img src={mediaUrl} alt={t("images.current")} className="size-full object-cover" />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 group-hover/preview:bg-slate-900/40 transition-colors">
              <ZoomInIcon className="size-5 text-white opacity-0 group-hover/preview:opacity-100 transition-opacity" aria-hidden />
            </span>
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setPicking(true)} className="inline-flex items-center justify-center gap-2 px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-sm">
              <RefreshCwIcon className="size-4" aria-hidden />
              {t("images.change")}
            </button>
            <button type="button" onClick={() => onChange(null)} className="inline-flex items-center justify-center gap-2 px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg text-sm">
              <Trash2Icon className="size-4" aria-hidden />
              {t("images.remove")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setPicking(true)} className="inline-flex items-center justify-center gap-2 px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-sm w-full border-dashed">
          <ImagePlusIcon className="size-4" aria-hidden />
          {t("images.add")}
        </button>
      )}
      {previewing && mediaUrl && (
        <ImagePreview src={mediaUrl} video={mediaType === "video"} onClose={() => setPreviewing(false)} />
      )}
      {picking && (
        <ImagePicker
          initialQuery={query}
          initialPrompt={prompt}
          onClose={() => setPicking(false)}
          onPick={(image) => {
            setPicking(false);
            onChange(image);
          }}
        />
      )}
    </div>
  );
};

export default MediaField;
