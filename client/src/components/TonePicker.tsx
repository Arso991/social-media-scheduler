import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TONES } from "../assets/assets";

interface TonePickerProps {
  value: string;
  onChange: (tone: string) => void;
  labelledBy?: string;
}

// A preset tone, or the user's own words ("chaleureux et un brin taquin")
const TonePicker = ({ value, onChange, labelledBy }: TonePickerProps) => {
  const { t } = useTranslation();
  const [custom, setCustom] = useState(() => !TONES.includes(value));

  return (
    <div>
      <div role="group" aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
        {TONES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={!custom && value === id}
            onClick={() => {
              setCustom(false);
              onChange(id);
            }}
            className="px-4 py-1.5 rounded-full text-sm transition-all border inline-flex items-center gap-1.5 bg-white border-slate-200 text-slate-500 hover:border-slate-300 aria-pressed:bg-brand-600 aria-pressed:border-brand-500 aria-pressed:text-white"
          >
            {t(`composer.tones.${id}`)}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={custom}
          onClick={() => {
            setCustom(true);
            onChange("");
          }}
          className="px-4 py-1.5 rounded-full text-sm transition-all border inline-flex items-center gap-1.5 bg-white border-slate-200 text-slate-500 hover:border-slate-300 aria-pressed:bg-brand-600 aria-pressed:border-brand-500 aria-pressed:text-white"
        >
          {t("tone.custom")}
        </button>
      </div>
      {custom && (
        <input
          type="text"
          autoFocus
          maxLength={60}
          aria-label={t("tone.customLabel")}
          placeholder={t("tone.customPlaceholder")}
          className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none focus:border-slate-400 mt-2"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
};

export default TonePicker;
