import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { ImageOffIcon, Loader2Icon, RotateCcwIcon, UploadIcon } from "lucide-react";
import DateTimeField from "./DateTimeField";
import { PLATFORMS } from "../assets/assets";
import { withNetworks, type ScheduleValue } from "../utils/networkSchedule";
import { uploadImage } from "../utils/uploadImage";
import { apiErrorMessage } from "../api/errors";

interface NetworkScheduleProps {
  idPrefix: string;
  platforms: string[];
  value: ScheduleValue;
  onChange: (value: ScheduleValue) => void;
  allowPast?: boolean;
  // Composer only: an image of its own for a network, imported by the user
  images?: Record<string, string>;
  onImageChange?: (platform: string, mediaUrl: string | null) => void;
  commonImage?: string | null;
}

const networkOf = (id: string) => PLATFORMS.find((p) => p.id === id);

const modeStyle = (on: boolean) =>
  `flex-1 px-3 py-2 rounded-lg text-sm text-center cursor-pointer transition-colors has-focus-visible:ring-2 has-focus-visible:ring-brand-500 ${
    on ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
  }`;

// When the post goes out: every network at once, or each at its own date
const NetworkSchedule = ({
  idPrefix,
  platforms,
  value,
  onChange,
  allowPast,
  images = {},
  onImageChange,
  commonImage,
}: NetworkScheduleProps) => {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState<string | null>(null);
  const several = platforms.length > 1;
  const perNetwork = several && value.mode === "perNetwork";

  const setMode = (mode: ScheduleValue["mode"]) => onChange(withNetworks({ ...value, mode }, platforms));

  const importFor = async (platform: string, file?: File) => {
    if (!file || !onImageChange) return;
    setUploading(platform);
    try {
      onImageChange(platform, (await uploadImage(file)).mediaUrl);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("networkSchedule.uploadFailed")));
    } finally {
      setUploading(null);
    }
  };

  return (
    <div className="space-y-4">
      {several && (
        <div role="radiogroup" aria-label={t("networkSchedule.mode")} className="flex gap-1 p-1 bg-slate-100 rounded-xl">
          {(["together", "perNetwork"] as const).map((mode) => (
            <label key={mode} className={modeStyle(value.mode === mode)}>
              <input
                type="radio"
                name={`${idPrefix}-mode`}
                className="sr-only"
                checked={value.mode === mode}
                onChange={() => setMode(mode)}
              />
              {t(`networkSchedule.${mode}`)}
            </label>
          ))}
        </div>
      )}

      {perNetwork ? (
        <div className="space-y-5">
          {platforms.map((p) => {
            const when = value.networks[p] ?? { date: value.date, time: value.time };
            return (
              <DateTimeField
                key={p}
                idPrefix={`${idPrefix}-${p}`}
                label={networkOf(p)?.name ?? p}
                date={when.date}
                time={when.time}
                allowPast={allowPast}
                onChange={(date, time) =>
                  onChange({ ...value, networks: { ...value.networks, [p]: { date, time } } })
                }
              />
            );
          })}
        </div>
      ) : (
        <DateTimeField
          idPrefix={idPrefix}
          label={t("dateField.when")}
          date={value.date}
          time={value.time}
          allowPast={allowPast}
          onChange={(date, time) => onChange({ ...value, date, time })}
        />
      )}

      {onImageChange && several && (
        <fieldset>
          <legend className="block text-xs text-slate-500 uppercase mb-1">{t("networkSchedule.images")}</legend>
          <p className="text-xs text-slate-500 mb-2">{t("networkSchedule.imagesHint")}</p>
          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {platforms.map((p) => {
              const network = networkOf(p);
              const Icon = network?.icon;
              const own = images[p];
              const shown = own ?? commonImage;
              const name = network?.name ?? p;
              return (
                <li key={p} className="flex items-center gap-3 px-3 py-2">
                  {Icon && <Icon className="size-4 shrink-0 text-slate-500" aria-hidden />}
                  <span className="flex-1 min-w-0 truncate text-sm text-slate-700">
                    {name}
                    <span className="block text-xs text-slate-500">
                      {own ? t("networkSchedule.own") : t("networkSchedule.common")}
                    </span>
                  </span>
                  <span className="size-10 shrink-0 rounded-md overflow-hidden bg-slate-100 flex items-center justify-center">
                    {shown ? (
                      <img src={shown} alt="" className="size-full object-cover" />
                    ) : (
                      <ImageOffIcon className="size-4 text-slate-400" aria-hidden />
                    )}
                  </span>
                  {own && (
                    <button
                      type="button"
                      onClick={() => onImageChange(p, null)}
                      aria-label={t("networkSchedule.commonFor", { network: name })}
                      title={t("networkSchedule.commonFor", { network: name })}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                    >
                      <RotateCcwIcon className="size-4" aria-hidden />
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-600 hover:bg-slate-50 cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-brand-500">
                    {uploading === p ? (
                      <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <UploadIcon className="size-3.5" aria-hidden />
                    )}
                    {t("networkSchedule.change")}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={uploading !== null}
                      aria-label={t("networkSchedule.changeFor", { network: name })}
                      onChange={(e) => {
                        importFor(p, e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
    </div>
  );
};

export default NetworkSchedule;
