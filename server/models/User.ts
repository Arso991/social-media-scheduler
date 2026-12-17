import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    name: { type: String, required: true },
    zernioProfileId: { type: String },
    // What the business does, used in every AI prompt (see services/ai/businessContext.ts)
    business: {
      sector: { type: String },
      customSector: { type: String },
      description: { type: String },
    },
    // false only for accounts created since onboarding exists: older ones
    // never have to go through it
    onboardingDone: { type: Boolean },
  },
  {
    timestamps: true,
    // The password hash never leaves the server in a response.
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.password;
        return ret;
      },
    },
  },
);

export const User = mongoose.model("User", userSchema);
