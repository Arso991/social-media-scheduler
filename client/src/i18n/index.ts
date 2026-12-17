import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import fr from "./locales/fr.json";
import { APP_NAME } from "../config/brand";

// French is the only language for now. To add one: create locales/<code>.json
// with the same keys, register it in `resources`, and add a language switch.
export const DEFAULT_LANGUAGE = "fr";

i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr } },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  interpolation: {
    escapeValue: false, // React already escapes
    // {{appName}} works in every text without passing it to t()
    defaultVariables: { appName: APP_NAME },
  },
  returnNull: false,
});

export default i18n;
