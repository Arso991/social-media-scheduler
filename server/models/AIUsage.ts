import mongoose from "mongoose";

// How many AI requests a user made on one day (UTC). One document per user
// and day; old ones are removed by MongoDB after 40 days.
const aiUsageSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  day: { type: String, required: true }, // "YYYY-MM-DD", in UTC
  text: { type: Number, default: 0 },
  image: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now, expires: 40 * 86_400 },
});

// The unique index is what makes the quota check atomic (see services/aiQuota.ts)
aiUsageSchema.index({ user: 1, day: 1 }, { unique: true });

export const AIUsage = mongoose.model("AIUsage", aiUsageSchema);
