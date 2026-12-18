// What the user's business does, given at onboarding and in Settings, so
// that every AI request writes as that business and not as a generic brand.

// Sector keys shared with the client (its labels live in fr.json).
// The French label is what the AI reads.
export const SECTORS: Record<string, string> = {
  food: "restauration, alimentation",
  fashion: "mode, textile",
  beauty: "beauté, coiffure, cosmétiques",
  retail: "commerce, boutique",
  services: "services aux particuliers ou aux entreprises",
  health: "santé, bien-être, sport",
  education: "formation, éducation",
  realEstate: "immobilier, construction",
  tech: "développement logiciel, numérique",
  marketing: "marketing, communication",
  events: "événementiel, tourisme, loisirs",
  crafts: "artisanat",
  other: "autre",
};

export const MAX_DESCRIPTION = 300;
export const MAX_CUSTOM_SECTOR = 60;

// customSector: the user's own words when no sector fits (sector "other")
export type Business = { sector?: string; customSector?: string; description?: string };

// One tidy line; triple quotes would close the """ block it goes in the prompt
const oneLine = (value: unknown) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").replace(/"{3,}/g, '"').trim() : "";

export class InvalidBusinessError extends Error {}

// What the user sent, cleaned; throws InvalidBusinessError on bad input.
export const cleanBusiness = (input: unknown): Business => {
  const raw = (input ?? {}) as Record<string, unknown>;
  const sector = typeof raw.sector === "string" ? raw.sector : "";
  if (sector && !(sector in SECTORS)) throw new InvalidBusinessError("Secteur d'activité inconnu");
  const description = oneLine(raw.description);
  const customSector = sector === "other" ? oneLine(raw.customSector) : "";
  if (customSector.length > MAX_CUSTOM_SECTOR) {
    throw new InvalidBusinessError(`Indiquez votre secteur en ${MAX_CUSTOM_SECTOR} caractères au plus`);
  }
  if (description.length > MAX_DESCRIPTION) {
    throw new InvalidBusinessError(`Décrivez votre activité en ${MAX_DESCRIPTION} caractères au plus`);
  }
  return {
    sector: sector || undefined,
    customSector: customSector || undefined,
    description: description || undefined,
  };
};

const describeBusiness = (business?: Business | null): string[] => {
  const lines = [];
  if (business?.sector === "other" && business.customSector) {
    lines.push(`Sector, in the owner's words: """${business.customSector}""".`);
  } else if (business?.sector && SECTORS[business.sector] && business.sector !== "other") {
    lines.push(`Sector: ${SECTORS[business.sector]}.`);
  }
  if (business?.description) lines.push(`The business, in the owner's words: """${business.description}"""`);
  return lines;
};

const NO_MADE_UP_FACTS = `Never invent facts about it (prices, addresses, opening hours, figures): where one is needed, write what is missing in square brackets, in the post's language, e.g. [adresse de la boutique].`;

// For promotional writing (campaigns): the lines to add to a prompt, or ""
// when the user said nothing.
export const businessContext = (business?: Business | null) => {
  const lines = describeBusiness(business);
  if (lines.length === 0) return "";
  return `You write for this business, to its customers. ${lines.join(" ")}
${NO_MADE_UP_FACTS}`;
};

// For everyday posts: the field is the author's expertise, the background of
// what they share, not a product to advertise.
export const authorContext = (business?: Business | null) => {
  const lines = describeBusiness(business);
  if (lines.length === 0) return "";
  return `The author works in this field: it is their expertise and the background of their posts, not something to advertise. ${lines.join(" ")}
${NO_MADE_UP_FACTS}`;
};
