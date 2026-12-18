import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { Account } from "../models/Account.js";
import { Post } from "../models/Post.js";
import { encryptToken } from "../utils/tokenCrypto.js";

let counter = 0;

export const createUser = async (overrides: Record<string, unknown> = {}) => {
  counter++;
  const user = await User.create({
    name: `User ${counter}`,
    email: `user${counter}@example.com`,
    password: "hashed",
    ...overrides,
  });
  const token = jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET!);
  return { user, token, auth: `Bearer ${token}` };
};

export const createZernioAccount = (user: any, overrides: Record<string, unknown> = {}) =>
  Account.create({
    user: user._id,
    platform: "linkedin",
    handle: "zernio-handle",
    provider: "zernio",
    zernioAccountId: `z-${++counter}`,
    status: "connected",
    ...overrides,
  });

export const createDirectLinkedInAccount = (
  user: any,
  overrides: Record<string, unknown> = {},
) =>
  Account.create({
    user: user._id,
    platform: "linkedin",
    handle: "Direct Member",
    provider: "direct",
    providerAccountId: `member-${++counter}`,
    accessToken: encryptToken("linkedin-access-token"),
    tokenExpiresAt: new Date(Date.now() + 86_400_000),
    status: "connected",
    ...overrides,
  });

export const createDirectFacebookAccount = (user: any, overrides: Record<string, unknown> = {}) =>
  Account.create({
    user: user._id,
    platform: "facebook",
    handle: "Boutique Awa",
    provider: "direct",
    providerAccountId: `page-${++counter}`,
    accessToken: encryptToken("page-access-token"),
    status: "connected",
    ...overrides,
  });

export const createDirectInstagramAccount = (user: any, overrides: Record<string, unknown> = {}) =>
  Account.create({
    user: user._id,
    platform: "instagram",
    handle: "boutique.awa",
    provider: "direct",
    providerAccountId: `ig-${++counter}`,
    accessToken: encryptToken("ig-access-token"),
    status: "connected",
    ...overrides,
  });

export const createPost = (user: any, overrides: Record<string, unknown> = {}) =>
  Post.create({
    user: user._id,
    content: "Hello (world)",
    platforms: ["linkedin"],
    scheduledFor: new Date(Date.now() - 60_000),
    status: "scheduled",
    ...overrides,
  });
