import { Veille } from "../../models/Veille.js";
import type { Business } from "../ai/businessContext.js";
import { buildPersonalPart, searchSector, summarizeWeb, type WebPart } from "./buildVeille.js";
import { weekStart } from "./week.js";

export const RETRY_MS = 60 * 60_000;
export const STALE_PENDING_MS = 5 * 60_000;
export const MAX_WEB_ATTEMPTS = 3;

// Mongoose types findOneAndUpdate results differently from documents
type VeilleDoc = any;

// The web part, or null when search or the model is unavailable: the veille
// is then made without web content rather than not at all. Search results
// are kept on the veille the first time, so no retry spends credits again.
// Writes are made only while `doc` still holds its claim (attemptedAt).
const webPart = async (doc: VeilleDoc, business: Business): Promise<WebPart | null> => {
  let results = doc.webResults;
  if (!results) {
    results = await searchSector(business).catch(() => null);
    if (!results) return null;
    await Veille.updateOne({ _id: doc._id, attemptedAt: doc.attemptedAt }, { $set: { webResults: results } });
  }
  if (results.length === 0) return null;
  try {
    return await summarizeWeb(business, results);
  } catch (error: any) {
    console.error("Veille : partie web indisponible", error?.message);
    return null;
  }
};

const generate = async (doc: VeilleDoc, business: Business, now: Date) => {
  const claim = { _id: doc._id, attemptedAt: doc.attemptedAt };
  try {
    const web = await webPart(doc, business);
    const personal = await buildPersonalPart(String(doc.user), business, web?.summary ?? "", now);
    await Veille.updateOne(claim, {
      $set: {
        status: "ready",
        webMissing: !web,
        summary: web?.summary ?? "",
        webItems: web?.webItems ?? [],
        sources: web?.sources ?? [],
        ...personal,
      },
    });
  } catch (error: any) {
    console.error("Veille : génération impossible", error?.message);
    await Veille.updateOne(claim, { $set: { status: "failed" } });
  }
};

const retryWeb = async (doc: VeilleDoc, business: Business) => {
  const web = await webPart(doc, business);
  if (!web) return;
  await Veille.updateOne(
    { _id: doc._id, attemptedAt: doc.attemptedAt },
    { $set: { webMissing: false, summary: web.summary, webItems: web.webItems, sources: web.sources } },
  );
};

// The week's veille of a user who described their activity. The first
// request of the week starts its generation; later requests only read it,
// except a bounded retry (failure, generation cut short, web part missing).
// The claim is atomic, so two requests at once start one generation. `work`
// is the generation started, if any: the controller does not wait for it.
export const ensureVeille = async (
  user: { _id: any; business?: Business | null },
  now = new Date(),
): Promise<{ veille: VeilleDoc; work: Promise<void> | null }> => {
  const business = user.business ?? {};
  const week = weekStart(now);
  const key = { user: user._id, week };

  let created = false;
  let doc: VeilleDoc | null;
  try {
    const result = await Veille.findOneAndUpdate(
      key,
      { $setOnInsert: { status: "pending", attemptedAt: now } },
      { upsert: true, returnDocument: "after", includeResultMetadata: true },
    );
    doc = result.value;
    created = !result.lastErrorObject?.updatedExisting;
  } catch (error: any) {
    if (error?.code !== 11000) throw error;
    doc = await Veille.findOne(key);
  }
  if (!doc) throw new Error("Veille introuvable");
  if (created) return { veille: doc, work: generate(doc, business, now) };

  const before = (ms: number) => new Date(now.getTime() - ms);
  // A failure, or a generation cut short (server restarted): start again
  const restart =
    (doc.status === "failed" && doc.attemptedAt < before(RETRY_MS)) ||
    (doc.status === "pending" && doc.attemptedAt < before(STALE_PENDING_MS));
  if (restart) {
    const claimed = await Veille.findOneAndUpdate(
      { _id: doc._id, status: doc.status, attemptedAt: doc.attemptedAt },
      { $set: { status: "pending", attemptedAt: now } },
      { returnDocument: "after" },
    );
    if (claimed) return { veille: claimed, work: generate(claimed, business, now) };
    return { veille: (await Veille.findById(doc._id)) ?? doc, work: null };
  }

  // Made without the web: only the web part is tried again, a few times
  if (doc.status === "ready" && doc.webMissing && doc.webAttempts < MAX_WEB_ATTEMPTS && doc.attemptedAt < before(RETRY_MS)) {
    const claimed = await Veille.findOneAndUpdate(
      { _id: doc._id, webMissing: true, webAttempts: doc.webAttempts, attemptedAt: doc.attemptedAt },
      { $set: { attemptedAt: now }, $inc: { webAttempts: 1 } },
      { returnDocument: "after" },
    );
    if (claimed) return { veille: claimed, work: retryWeb(claimed, business) };
  }
  return { veille: doc, work: null };
};
