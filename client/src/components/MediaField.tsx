import { useState } from "react";
import { ImagePlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import { useTranslation } from "react-i18next";
import ImagePicker, { type PickedImage } from "./ImagePicker";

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

  return (
    <div>
      {mediaUrl ? (
        <div className="flex items-center gap-3">
          {mediaType === "video" ? (
            <video src={mediaUrl} className="size-20 rounded-md object-cover bg-slate-100" muted />
          ) : (
            <img src={mediaUrl} alt={t("images.current")} className="size-20 rounded-md object-cover bg-slate-100" />
          )}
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
