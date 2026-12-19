import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Account } from "../../models/Account.js";
import { disconnectLegacyInstagram } from "../../migrations/instagramLogin.js";
import { createDirectFacebookAccount, createDirectInstagramAccount, createUser } from "../helpers.js";

describe("disconnectLegacyInstagram", () => {
  beforeEach(() => {
    process.env.INSTAGRAM_APP_ID = "ig-app";
    process.env.INSTAGRAM_APP_SECRET = "ig-secret";
    process.env.INSTAGRAM_REDIRECT_URI = "http://api.test/api/oauth/instagram/callback";
  });
  afterEach(() => {
    delete process.env.INSTAGRAM_APP_ID;
    delete process.env.INSTAGRAM_APP_SECRET;
    delete process.env.INSTAGRAM_REDIRECT_URI;
  });

  it("disconnects the Instagram accounts connected the old way, once", async () => {
    const { user } = await createUser();
    const legacy = await createDirectInstagramAccount(user);
    const { user: u2 } = await createUser();
    const renewed = await createDirectInstagramAccount(u2, { tokenExpiresAt: new Date(Date.now() + 50 * 86_400_000) });
    const facebook = await createDirectFacebookAccount(user);

    expect(await disconnectLegacyInstagram()).toBe(1);
    expect(await disconnectLegacyInstagram()).toBe(0);

    expect((await Account.findById(legacy._id))?.status).toBe("disconnected");
    expect((await Account.findById(renewed._id))?.status).toBe("connected");
    expect((await Account.findById(facebook._id))?.status).toBe("connected");
  });

  it("removes them when Instagram goes through Zernio: they could never be used again", async () => {
    delete process.env.INSTAGRAM_APP_ID;
    const { user } = await createUser();
    const legacy = await createDirectInstagramAccount(user);

    expect(await disconnectLegacyInstagram()).toBe(1);
    expect(await Account.findById(legacy._id)).toBeNull();
  });
});
