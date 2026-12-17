import { describe, expect, it } from "vitest";
import { decryptToken, encryptToken } from "../../utils/tokenCrypto.js";

describe("tokenCrypto", () => {
  it("decrypts what it encrypted, accents included", () => {
    expect(decryptToken(encryptToken("jeton-éà-123"))).toBe("jeton-éà-123");
  });

  it("never stores the token in clear and uses a fresh IV each time", () => {
    const a = encryptToken("same-token");
    const b = encryptToken("same-token");
    expect(a).not.toContain("same-token");
    expect(a).not.toBe(b);
  });

  it("rejects a tampered value", () => {
    const [v, iv, tag, data] = encryptToken("token").split(":");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 1;
    expect(() =>
      decryptToken([v, iv, tag, flipped.toString("base64")].join(":")),
    ).toThrow();
  });

  it("rejects an unknown format", () => {
    expect(() => decryptToken("plain-token")).toThrow(/format/);
  });

  it("refuses a key of the wrong length", () => {
    const saved = process.env.TOKEN_ENCRYPTION_KEY;
    process.env.TOKEN_ENCRYPTION_KEY = "abcd";
    try {
      expect(() => encryptToken("x")).toThrow(/TOKEN_ENCRYPTION_KEY/);
    } finally {
      process.env.TOKEN_ENCRYPTION_KEY = saved;
    }
  });
});
