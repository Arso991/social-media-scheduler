import mongoose from "mongoose";

// One user's veille for one week (starting Monday 00:00 UTC). Made the first
// time it is asked for in the week (services/veille/ensureVeille.ts).
const veilleSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    week: { type: Date, required: true },
    status: { type: String, enum: ["pending", "ready", "failed"], default: "pending" },
    attemptedAt: { type: Date, default: Date.now },
    // Made without web search (no key, quota used up): only the web part is
    // tried again, a few times in the week
    webMissing: { type: Boolean, default: false },
    webAttempts: { type: Number, default: 0 },
    // Tavily's results, kept once searched: a retry asks the model again
    // without searching (and spending credits) again. Unset: not searched yet.
    webResults: {
      type: [{ _id: false, title: String, url: String, content: String, publishedAt: String }],
      default: undefined,
    },
    summary: { type: String, default: "" },
    tips: { type: [String], default: [] },
    webItems: {
      type: [{ _id: false, title: String, url: String, source: String, why: String }],
      default: [],
    },
    ideas: { type: [String], default: [] },
    style: { type: String, default: "" },
    sources: { type: [{ _id: false, title: String, url: String }], default: [] },
  },
  { timestamps: true },
);

// Unique: two requests at once make one veille, not two
veilleSchema.index({ user: 1, week: 1 }, { unique: true });

export const Veille = mongoose.model("Veille", veilleSchema);
