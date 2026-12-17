import { useTranslation } from "react-i18next";
import type { Business } from "../context/AuthContext";
import { MAX_CUSTOM_SECTOR, MAX_DESCRIPTION, SECTORS } from "../config/sectors";

interface BusinessFormProps {
  value: Business;
  onChange: (value: Business) => void;
}

// The user's sector and a sentence about their business: the AI writes as them
const BusinessForm = ({ value, onChange }: BusinessFormProps) => {
  const { t } = useTranslation();
  const description = value.description ?? "";

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="block text-xs text-slate-500 uppercase mb-2">{t("business.sectorLabel")}</legend>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {SECTORS.map((s) => {
            const selected = value.sector === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ ...value, sector: selected ? undefined : s.id })}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm text-left transition-colors ${
                  selected
                    ? "border-brand-300 bg-brand-50 text-brand-700"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                <s.icon className="size-4 shrink-0" aria-hidden />
                {t(`business.sectors.${s.id}`)}
              </button>
            );
          })}
        </div>
        {value.sector === "other" && (
          <div className="mt-3">
            <label htmlFor="business-custom-sector" className="sr-only">
              {t("business.customSectorLabel")}
            </label>
            <input
              id="business-custom-sector"
              autoFocus
              maxLength={MAX_CUSTOM_SECTOR}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none focus:border-slate-400"
              placeholder={t("business.customSectorPlaceholder")}
              value={value.customSector ?? ""}
              onChange={(e) => onChange({ ...value, customSector: e.target.value })}
            />
          </div>
        )}
      </fieldset>

      <div>
        <label htmlFor="business-description" className="block text-xs text-slate-500 uppercase mb-2">
          {t("business.descriptionLabel")}
        </label>
        <textarea
          id="business-description"
          rows={3}
          maxLength={MAX_DESCRIPTION}
          className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none focus:border-slate-400 resize-none"
          placeholder={t("business.descriptionPlaceholder")}
          value={description}
          onChange={(e) => onChange({ ...value, description: e.target.value })}
        />
        <p className="text-xs text-slate-400 mt-1 flex justify-between gap-4">
          <span>{t("business.descriptionHint")}</span>
          <span>{t("business.length", { count: description.length, max: MAX_DESCRIPTION })}</span>
        </p>
      </div>
    </div>
  );
};

export default BusinessForm;
