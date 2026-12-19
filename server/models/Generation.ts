import mongoose from "mongoose";

const generationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    prompt: { type: String, required: true },
    content: { type: String, required: true },
    // The networks a version was written for, and those versions
    platforms: [{ type: String }],
    variants: { type: Map, of: String },
    mediaUrl: { type: String },
    mediaType: { type: String, enum: ["image", "video"] },
    // An image replacing the common one on a single network
    mediaByPlatform: { type: Map, of: String },
    tone: { type: String },
    // Kept so the image picker can suggest an AI image or stock photos later
    imagePrompt: { type: String },
    imageKeywords: { type: String },
    // The posts scheduled from it (one per network when each has its own
    // date), so it is not scheduled twice
    posts: [{ type: mongoose.Schema.Types.ObjectId, ref: "Post" }],
  },
  { timestamps: true },
);

// The composer's history, read a page at a time
generationSchema.index({ user: 1, _id: -1 });

export const Generation = mongoose.model("Generation", generationSchema);
