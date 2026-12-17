// The product's name and the publisher details shown in the legal pages.
// Fields marked "À compléter" must be filled in before going public: Meta's
// app review checks the privacy policy.
export const APP_NAME = "Calenpost";

export const LEGAL = {
  publisher: "G. Arsène",
  address: "Abomey-Calavi, Atlantique, Bénin",
  registration: "0 2021 1380 7607",
  contactEmail: "arsenegnanhoungbe@gmail.com",
  governingLaw: "Bénin",
  lastUpdated: "16 décembre 2026",
} as const;

export const LEGAL_ROUTES = {
  privacy: "/confidentialite",
  terms: "/conditions",
  dataDeletion: "/suppression-donnees",
} as const;
