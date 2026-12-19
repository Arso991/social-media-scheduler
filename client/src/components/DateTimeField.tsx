import { useTranslation } from "react-i18next";
import { CalendarIcon, ClockIcon, SparklesIcon } from "lucide-react";
import { addDays, dayKey, timeKey } from "../utils/calendar";
import { nextMonday, relativeWhen } from "../utils/relativeWhen";

interface DateTimeFieldProps {
  idPrefix: string;
  label: string;
  date: string; // AAAA-MM-JJ
  time: string; // HH:MM
  onChange: (date: string, time: string) => void;
  showTime?: boolean;
  showRelative?: boolean;
  allowPast?: boolean;
}

const QUICK_TIMES = ["09:00", "12:30", "18:00"];

const CHIP =
  "px-2.5 py-1 rounded-full text-xs border transition-colors active:scale-95 disabled:opacity-40 disabled:pointer-events-none";
const chipStyle = (on: boolean) =>
  on
    ? "bg-brand-600 border-brand-600 text-white"
    : "bg-white border-slate-200 text-slate-600 hover:border-brand-300 hover:text-brand-700";

// Opens the system picker wherever the tile is clicked (browsers that only
// open it from their own small icon otherwise)
const openPicker = (input: HTMLInputElement) => {
  try {
    input.showPicker?.();
  } catch {
    // Not allowed here: the field still takes typing
  }
};

// Date and time on one light line, over the browser's own fields: the
// system picker still opens (best on phones), only the look changes.
const DateTimeField = ({
  idPrefix,
  label,
  date,
  time,
  onChange,
  showTime = true,
  showRelative = true,
  allowPast = false,
}: DateTimeFieldProps) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const now = new Date();
  const today = dayKey(now);
  const shortcuts = [
    { label: t("dateField.today"), value: today },
    { label: t("dateField.tomorrow"), value: dayKey(addDays(now, 1)) },
    { label: t("dateField.monday"), value: dayKey(nextMonday(now)) },
  ];

  const [year, month, day] = date.split("-").map(Number);
  const picked = date ? new Date(year, month - 1, day) : null;
  const when = date && time ? new Date(`${date}T${time}`) : null;
  const relative = when && showRelative && showTime ? relativeWhen(when, now, locale) : null;

  return (
    <fieldset className="space-y-2">
      <legend className="block text-xs text-slate-500 uppercase mb-2">{label}</legend>

      <div className="flex flex-wrap items-center gap-2">
        <Field icon={CalendarIcon} wide>
          <span aria-hidden="true" className={picked ? "text-slate-900 first-letter:uppercase" : "text-slate-400"}>
            {picked
              ? picked.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })
              : t("dateField.chooseDate")}
          </span>
          <input
            id={`${idPrefix}-date`}
            type="date"
            aria-label={t("scheduler.date")}
            min={allowPast ? undefined : today}
            value={date}
            onChange={(e) => onChange(e.target.value, time)}
            onClick={(e) => openPicker(e.currentTarget)}
            className="absolute inset-0 size-full opacity-0 cursor-pointer"
          />
        </Field>

        {showTime && (
          <Field icon={ClockIcon}>
            <span aria-hidden="true" className={time ? "text-slate-900 tabular-nums" : "text-slate-400"}>
              {time || t("dateField.chooseTime")}
            </span>
            <input
              id={`${idPrefix}-time`}
              type="time"
              aria-label={t("scheduler.time")}
              value={time}
              onChange={(e) => onChange(date, e.target.value)}
              onClick={(e) => openPicker(e.currentTarget)}
              className="absolute inset-0 size-full opacity-0 cursor-pointer"
            />
          </Field>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {shortcuts.map((s) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={date === s.value}
            onClick={() => onChange(s.value, time)}
            className={`${CHIP} ${chipStyle(date === s.value)}`}
          >
            {s.label}
          </button>
        ))}
        {showTime && (
          <>
            <span aria-hidden="true" className="mx-1 h-4 w-px bg-slate-200" />
            {QUICK_TIMES.map((quick) => (
              <button
                key={quick}
                type="button"
                aria-pressed={time === quick}
                disabled={!allowPast && date === today && quick <= timeKey(now)}
                onClick={() => onChange(date, quick)}
                className={`${CHIP} tabular-nums ${chipStyle(time === quick)}`}
              >
                {quick}
              </button>
            ))}
          </>
        )}
      </div>

      {/* Always mounted, so its first message is announced too */}
      <p
        aria-live="polite"
        className={`flex items-center gap-1.5 text-xs empty:hidden ${relative?.key === "past" ? "text-amber-700" : "text-brand-700"}`}
      >
        {relative && (
          <>
            <SparklesIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span key={relative.key + (relative.params?.count ?? "")} className="tick-up">
              {t(`dateField.relative.${relative.key}`, {
                ...relative.params,
                period: relative.params?.period ? t(`dateField.period.${relative.params.period}`) : undefined,
              })}
            </span>
          </>
        )}
      </p>
    </fieldset>
  );
};

// A compact field: icon and value over the real input
const Field = ({ icon: Icon, wide, children }: { icon: React.ElementType; wide?: boolean; children: React.ReactNode }) => (
  <div
    className={`relative inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm transition-colors hover:border-brand-300 focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-100 ${wide ? "min-w-40" : "min-w-24"}`}
  >
    <Icon className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
    {children}
  </div>
);

export default DateTimeField;
