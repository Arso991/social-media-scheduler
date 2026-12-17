import mongoose from "mongoose";

const accountSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    platform: {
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
      required: true,
    },
    handle: { type: String, required: true },
    // "direct" = published through the network's own API, "zernio" = through Zernio
    provider: { type: String, enum: ["zernio", "direct"], default: "zernio" },
    // The account's id on the network (LinkedIn member id), for direct accounts
    providerAccountId: { type: String },
    zernioAccountId: { type: String },
    // Encrypted (utils/tokenCrypto.ts) and never sent to the client
    accessToken: { type: String, select: false },
    refreshToken: { type: String, select: false },
    tokenExpiresAt: { type: Date },
    status: {
      type: String,
      enum: ["connected", "disconnected"],
      default: "connected",
    },
    avatarUrl: { type: String },
  },
  { timestamps: true },
);

export const Account = mongoose.model("Account", accountSchema);
