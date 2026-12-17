import mongoose from "mongoose";

const campaignSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true },
    // What the user asked for, e.g. "Lancement de ma boutique de wax à Cotonou"
    topic: { type: String, required: true },
    tone: { type: String },
    platforms: { type: [String], required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
  },
  { timestamps: true },
);

export const Campaign = mongoose.model("Campaign", campaignSchema);
