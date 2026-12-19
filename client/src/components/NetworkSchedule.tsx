import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { ImageOffIcon, Loader2Icon, RotateCcwIcon, UploadIcon } from "lucide-react";
import DateTimeField from "./DateTimeField";
import NetworkTabs from "./NetworkTabs";
import { PLATFORMS } from "../assets/assets";
import { missingDate, withNetworks, type ScheduleValue } from "../utils/networkSchedule";
import { uploadImage } from "../utils/uploadImage";
import { apiErrorMessage } from "../api/errors";

interface ScheduleProps {
  idPrefix: string;
  platforms: string[];
  value: ScheduleValue;
  onChange: (value: ScheduleValue) => void;
  allowPast?: boolean;
  // An image of its own for a network, imported by the user
  images?: Record<string, string>;
  onImageChange?: (platform: string, mediaUrl: string | null) => void;
  commonImage?: string | null;
  // The common media is a video: no thumbnail, but it is not "no image"
  commonVideo?: boolean;
}

interface NetworkScheduleProps extends ScheduleProps {
  // The network tabs are shown elsewhere (the text tabs), with
  // <NetworkExtras> in each: only the mode and the common date here
  embedded?: boolean;
}

const networkOf = (id: string) => PLATFORMS.find((p) => p.id === id);

const modeStyle = (on: boolean) =>
  `flex-1 px-3 py-1.5 rounded-lg text-sm text-center cursor-pointer transition-colors has-focus-visible:ring-2 has-focus-visible:ring-brand-500 ${
    on ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
  }`;

// When the post goes out: every network at once, or each at its own date
const NetworkSchedule = ({ embedded, ...props }: NetworkScheduleProps) => {
  const { t } = useTranslation();
  const { idPrefix, platforms, value, onChange, allowPast, onImageChange } = props;
  const several = platforms.length > 1;
  const perNetwork = several && value.mode === "perNetwork";
  const setMode = (mode: ScheduleValue["mode"]) => onChange(withNetworks({ ...value, mode }, platforms));
  const ownTabs = !embedded && several && (perNetwork || Boolean(onImageChange));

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

      {!perNetwork && (
        <DateTimeField
          idPrefix={idPrefix}
          label={t("dateField.when")}
          date={value.date}
          time={value.time}
          allowPast={allowPast}
          onChange={(date, time) => onChange({ ...value, date, time })}
        />
      )}

      {ownTabs && (
        <NetworkTabs
          platforms={platforms}
          label={t("networkSchedule.tabs")}
          flagged={(p) => missingDate(value, platforms, p)}
        >
          {(p) => <NetworkExtras {...props} platform={p} />}
        </NetworkTabs>
      )}
    </div>
  );
};

// What one network has of its own, shown in its tab: its image (when the
// form offers one per network) and, when each has its own, its date
export const NetworkExtras = ({
  platform,
  idPrefix,
  platforms,
  value,
  onChange,
  allowPast,
  images = {},
  onImageChange,
  commonImage,
  commonVideo,
}: ScheduleProps & { platform: string }) => {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const several = platforms.length > 1;
  const perNetwork = several && value.mode === "perNetwork";
  const name = networkOf(platform)?.name ?? platform;
  const own = images[platform];
  const shown = own ?? commonImage;
  const when = value.networks[platform] ?? { date: value.date, time: value.time };

  const importFile = async (file?: File) => {
    if (!file || !onImageChange) return;
    setUploading(true);
    try {
      onImageChange(platform, (await uploadImage(file)).mediaUrl);
    } catch (error) {
      toast.error(apiErrorMessage(error, t("networkSchedule.uploadFailed")));
    } finally {
      setUploading(false);
    }
  };

  if (!perNetwork && !(onImageChange && several)) return null;

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      {onImageChange && several && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="size-12 shrink-0 rounded-md overflow-hidden bg-slate-100 flex items-center justify-center">
            {shown ? (
              <img src={shown} alt="" className="size-full object-cover" />
            ) : (
              <ImageOffIcon className="size-4 text-slate-400" aria-hidden />
            )}
          </span>
          <span className="flex-1 min-w-32 text-sm text-slate-700">
            {own
              ? t("networkSchedule.own")
              : shown
                ? t("networkSchedule.common")
                : commonVideo
                  ? t("networkSchedule.commonVideo")
                  : t("networkSchedule.none")}
            {!own && shown && <span className="block text-xs text-slate-500">{t("networkSchedule.imagesHint")}</span>}
          </span>
          {own && (
            <button
              type="button"
              onClick={() => onImageChange(platform, null)}
              aria-label={t("networkSchedule.commonFor", { network: name })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-slate-50"
            >
              <RotateCcwIcon className="size-3.5" aria-hidden />
              {t("networkSchedule.commonShort")}
            </button>
          )}
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-600 hover:bg-slate-50 cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-brand-500">
            {uploading ? <Loader2Icon className="size-3.5 animate-spin" aria-hidden /> : <UploadIcon className="size-3.5" aria-hidden />}
            {t("networkSchedule.changeShort", { network: name })}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={uploading}
              aria-label={t("networkSchedule.changeFor", { network: name })}
              onChange={(e) => {
                importFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      )}

      {perNetwork && (
        <DateTimeField
          idPrefix={`${idPrefix}-${platform}`}
          label={t("networkSchedule.whenFor", { network: name })}
          date={when.date}
          time={when.time}
          allowPast={allowPast}
          onChange={(date, time) => onChange({ ...value, networks: { ...value.networks, [platform]: { date, time } } })}
        />
      )}
    </div>
  );
};

export default NetworkSchedule;
