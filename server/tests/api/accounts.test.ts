import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import zernio from "../../config/zernio.js";
import { Account } from "../../models/Account.js";
import { createDirectLinkedInAccount, createUser, createZernioAccount } from "../helpers.js";

describe("GET /api/accounts", () => {
  it("lists only the user's own accounts, never their access tokens", async () => {
    const { user, auth } = await createUser();
    const { user: other } = await createUser();
    await createDirectLinkedInAccount(user);
    await createZernioAccount(other);

    const res = await request(app).get("/api/accounts").set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ platform: "linkedin", provider: "direct" });
    expect(res.body[0].accessToken).toBeUndefined();
    expect(res.body[0].refreshToken).toBeUndefined();
  });
});

describe("DELETE /api/accounts/:id", () => {
  it("refuses to disconnect another user's account", async () => {
    const { auth } = await createUser();
    const { user: other } = await createUser();
    const account = await createZernioAccount(other);

    const res = await request(app)
      .delete(`/api/accounts/${account._id}`)
      .set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(await Account.exists({ _id: account._id })).toBeTruthy();
  });

  it("removes a direct account without calling Zernio", async () => {
    const { user, auth } = await createUser();
    const account = await createDirectLinkedInAccount(user);
    const zernioDelete = vi.spyOn(zernio.accounts, "deleteAccount");

    const res = await request(app)
      .delete(`/api/accounts/${account._id}`)
      .set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(zernioDelete).not.toHaveBeenCalled();
    expect(await Account.exists({ _id: account._id })).toBeNull();
  });

  it("also removes a Zernio account on Zernio's side", async () => {
    const { user, auth } = await createUser();
    const account = await createZernioAccount(user);
    const zernioDelete = vi
      .spyOn(zernio.accounts, "deleteAccount")
      .mockResolvedValue({} as any);

    const res = await request(app)
      .delete(`/api/accounts/${account._id}`)
      .set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(zernioDelete).toHaveBeenCalledWith({
      path: { accountId: account.zernioAccountId },
    });
  });
});
