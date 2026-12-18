import mongoose from "mongoose";

const postSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true },
    // One text per network (see services/variants.ts); `content` is the fallback
    variants: { type: Map, of: String },
    mediaUrl: { type: String },
    mediaType: { type: String, enum: ["image", "video"] },
    platforms: {
      type: [
        {
          type: String,
          enum: [
            "twitter",
            "linkedin",
            "facebook",
            "instagram",
            "facebook_page",
            "linkedin_page",
            "instagram_business",
          ],
        },
      ],
      required: true,
      validate: {
        validator: (v: string[]) => Array.isArray(v) && v.length > 0,
        message: "At least one platform is required",
      },
    },
    scheduledFor: { type: Date, required: true },
    status: {
      type: String,
      enum: ["draft", "scheduled", "publishing", "published", "failed"],
      default: "scheduled",
    },
    publishingStartedAt: { type: Date },
    publishedAt: { type: Date },
    zernioPostId: { type: String },
    // Posts published through a network's own API (one per direct account)
    externalPosts: [
      {
        platform: { type: String },
        account: { type: mongoose.Schema.Types.ObjectId, ref: "Account" },
        postId: { type: String },
        // Last figures read from the network (statistics), and when
        metrics: {
          views: { type: Number },
          reactions: { type: Number },
          comments: { type: Number },
          shares: { type: Number },
          saves: { type: Number },
        },
        metricsAt: { type: Date },
      },
    ],
    error: { type: String },
    // Set when the post was written as part of a themed campaign
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: "Campaign" },
    campaignPhase: { type: String },
  },
  { timestamps: true },
);

export const Post = mongoose.model("Post", postSchema);
