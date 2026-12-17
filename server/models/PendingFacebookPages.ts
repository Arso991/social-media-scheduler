import mongoose from "mongoose";
import { encryptToken } from "../utils/tokenCrypto.js";

// The Pages a user manages, between Facebook's callback and the moment they
// choose one in the app. Tokens are encrypted; MongoDB drops the document
// once it expires.
const TTL_MS = 15 * 60 * 1000;

const pendingSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  pages: [
    {
      _id: false,
      id: { type: String, required: true },
      name: { type: String, required: true },
      picture: { type: String },
      accessToken: { type: String, required: true },
    },
  ],
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

pendingSchema.statics.store = function (
  user: unknown,
  pages: { id: string; name: string; picture?: string; accessToken: string }[],
) {
  return this.create({
    user,
    pages: pages.map((p) => ({ ...p, accessToken: encryptToken(p.accessToken) })),
    expiresAt: new Date(Date.now() + TTL_MS),
  });
};

type PendingModel = mongoose.Model<mongoose.InferSchemaType<typeof pendingSchema>> & {
  store(
    user: unknown,
    pages: { id: string; name: string; picture?: string; accessToken: string }[],
  ): Promise<mongoose.HydratedDocument<mongoose.InferSchemaType<typeof pendingSchema>>>;
};

export const PendingFacebookPages = mongoose.model("PendingFacebookPages", pendingSchema) as unknown as PendingModel;
