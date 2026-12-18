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
    tone: { type: String },
    // Kept so the image picker can suggest an AI image or stock photos later
    imagePrompt: { type: String },
    imageKeywords: { type: String },
    // The post scheduled from it, so it is not scheduled twice
    post: { type: mongoose.Schema.Types.ObjectId, ref: "Post" },
  },
  { timestamps: true },
);

export const Generation = mongoose.model("Generation", generationSchema);
