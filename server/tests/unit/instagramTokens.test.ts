import { beforeEach, describe, expect, it, vi } from "vitest";
import { Account } from "../../models/Account.js";
import { InstagramAuthError, refreshInstagramToken } from "../../services/providers/instagram.js";
import { onceADay, renewInstagramTokens } from "../../services/instagramTokens.js";
import { decryptToken, encryptToken } from "../../utils/tokenCrypto.js";
import { createDirectInstagramAccount, createUser } from "../helpers.js";

vi.mock("../../services/providers/instagram.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/providers/instagram.js")>()),
  refreshInstagramToken: vi.fn(),
}));

const refresh = vi.mocked(refreshInstagramToken);
const DAY = 86_400_000;
const NOW = new Date("2027-01-10T12:00:00Z");
const in_ = (days: number) => new Date(NOW.getTime() + days * DAY);
const RENEWED = in_(60);

const reload = (account: any) => Account.findById(account._id).select("+accessToken").lean();

describe("renewInstagramTokens", () => {
  beforeEach(() => {
    refresh.mockReset().mockResolvedValue({ accessToken: "renewed-token", expiresAt: RENEWED });
  });

  it("renews the tokens that expire within 10 days, and only those", async () => {
    const { user } = await createUser();
    const soon = await createDirectInstagramAccount(user, { tokenExpiresAt: in_(5) });
    const { user: other } = await createUser();
    const later = await createDirectInstagramAccount(other, { tokenExpiresAt: in_(30) });

    expect(await renewInstagramTokens(NOW)).toBe(1);

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith("ig-access-token");
    const saved = await reload(soon);
    expect(decryptToken(saved!.accessToken!)).toBe("renewed-token");
    expect(saved?.tokenExpiresAt).toEqual(RENEWED);
    expect((await reload(later))?.tokenExpiresAt).toEqual(in_(30));
  });

  it("disconnects an account whose token is refused or already expired, and still renews the others", async () => {
    const { user } = await createUser();
    const refused = await createDirectInstagramAccount(user, { tokenExpiresAt: in_(3) });
    const { user: u2 } = await createUser();
    const expired = await createDirectInstagramAccount(u2, { tokenExpiresAt: in_(-1) });
    const { user: u3 } = await createUser();
    const fine = await createDirectInstagramAccount(u3, { tokenExpiresAt: in_(4) });
    refresh.mockImplementation(async (token: string) => {
      if (refresh.mock.calls.length === 1) throw new InstagramAuthError("refusé");
      return { accessToken: `${token}-renewed`, expiresAt: RENEWED };
    });

    await renewInstagramTokens(NOW);

    expect(refresh).toHaveBeenCalledTimes(2);
    expect((await reload(refused))?.status).toBe("disconnected");
    expect((await reload(expired))?.status).toBe("disconnected");
    expect((await reload(fine))?.status).toBe("connected");
    expect((await reload(fine))?.tokenExpiresAt).toEqual(RENEWED);
  });

  it("keeps the account when Meta is down", async () => {
    const { user } = await createUser();
    const account = await createDirectInstagramAccount(user, { tokenExpiresAt: in_(2) });
    refresh.mockRejectedValue(new Error("Meta down"));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});

    expect(await renewInstagramTokens(NOW)).toBe(0);

    const saved = await reload(account);
    expect(saved?.status).toBe("connected");
    expect(decryptToken(saved!.accessToken!)).toBe("ig-access-token");
  });

  it("does not undo a reconnection made while it runs", async () => {
    const { user } = await createUser();
    const account = await createDirectInstagramAccount(user, { tokenExpiresAt: in_(5) });
    const reconnect = () =>
      Account.updateOne({ _id: account._id }, { accessToken: encryptToken("fresh-token"), tokenExpiresAt: in_(60), status: "connected" });

    refresh.mockImplementationOnce(async () => {
      await reconnect();
      return { accessToken: "renewed-token", expiresAt: RENEWED };
    });
    await renewInstagramTokens(NOW);
    expect(decryptToken((await reload(account))!.accessToken!)).toBe("fresh-token");

    await Account.updateOne({ _id: account._id }, { tokenExpiresAt: in_(5) });
    refresh.mockImplementationOnce(async () => {
      await reconnect();
      throw new InstagramAuthError("refusé");
    });
    await renewInstagramTokens(NOW);
    expect((await reload(account))?.status).toBe("connected");
  });
});

describe("onceADay", () => {
  it("runs at most once a day, never twice at the same time, and again after a pass that failed", async () => {
    let calls = 0;
    let fail = false;
    let release: () => void = () => {};
    const task = vi.fn(async () => {
      calls++;
      if (fail) throw new Error("Mongo down");
      if (calls === 1) await new Promise<void>((r) => (release = r));
    });
    const run = onceADay(task);
    const hour = 3_600_000;

    const first = run(NOW);
    await run(new Date(NOW.getTime() + 1000)); // the first one is still running
    release();
    await first;
    await run(new Date(NOW.getTime() + hour));
    expect(task).toHaveBeenCalledTimes(1);

    fail = true;
    await expect(run(new Date(NOW.getTime() + 25 * hour))).rejects.toThrow();
    fail = false;
    await run(new Date(NOW.getTime() + 25 * hour + 60_000));
    expect(task).toHaveBeenCalledTimes(3);
  });
});
