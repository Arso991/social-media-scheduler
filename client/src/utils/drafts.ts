// Form drafts kept in the browser by useDraft, one key per user and field
export const DRAFT_PREFIX = "calenpost:draft:";

// Every draft of this browser, forgotten on sign-out
export const clearDrafts = () => {
  Object.keys(localStorage)
    .filter((key) => key.startsWith(DRAFT_PREFIX))
    .forEach((key) => localStorage.removeItem(key));
};
