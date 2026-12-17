import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AIUnavailableError,
  cleanTone,
  configuredProviders,
  COOLDOWN_MS,
  MAX_COOLDOWN_MS,
  extractJSON,
  generateJSON,
  resetProviderHealth,
} from "../../services/ai/textModel.js";

const provider = (name: string, run: () => Promise<string>) => ({ name, run: vi.fn(run) });
const accept = (raw: any) => {
  if (!raw.content) throw new Error("empty");
  return raw.content as string;
};

describe("generateJSON", () => {
  beforeEach(() => resetProviderHealth());

  it("sets a failing model aside for a while, and tries it again afterwards", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let clock = 1_000;
    const now = () => clock;
    const slow = provider("slow", async () => Promise.reject(new Error("Gateway Timeout")));
    const fast = provider("fast", async () => '{"content": "ok"}');

    await generateJSON("p", accept, [slow, fast], now);
    await generateJSON("p", accept, [slow, fast], now);
    expect(slow.run).toHaveBeenCalledTimes(1);

    clock += COOLDOWN_MS + 1;
    await generateJSON("p", accept, [slow, fast], now);
    expect(slow.run).toHaveBeenCalledTimes(2);
  });

  it("sets a model that keeps failing aside for longer and longer, up to an hour", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let clock = 0;
    const now = () => clock;
    let up = false;
    const flaky = provider("flaky", async () => (up ? '{"content": "ok"}' : Promise.reject(new Error("504"))));
    const fast = provider("fast", async () => '{"content": "ok"}');
    // Each failure doubles the pause: 5, 10, 20, 40, then 60 min at most
    for (const pause of [5, 10, 20, 40, 60, 60]) {
      await generateJSON("p", accept, [flaky, fast], now);
      const calls = flaky.run.mock.calls.length;
      clock += pause * 60_000 - 1;
      await generateJSON("p", accept, [flaky, fast], now);
      expect(flaky.run.mock.calls.length).toBe(calls);
      clock += 1;
    }
    expect(MAX_COOLDOWN_MS).toBe(60 * 60_000);
    // A success clears the record: the next failure pauses 5 min again
    up = true;
    await generateJSON("p", accept, [flaky, fast], now);
    up = false;
    await generateJSON("p", accept, [flaky, fast], now);
    const calls = flaky.run.mock.calls.length;
    clock += COOLDOWN_MS;
    await generateJSON("p", accept, [flaky, fast], now);
    expect(flaky.run.mock.calls.length).toBe(calls + 1);
  });

  it("still tries a model set aside when every other one fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fails = true;
    const flaky = provider("flaky", async () => (fails ? Promise.reject(new Error("503")) : '{"content": "revenu"}'));
    const down = provider("down", async () => Promise.reject(new Error("down")));

    await expect(generateJSON("p", accept, [flaky])).rejects.toThrow(AIUnavailableError);
    fails = false;
    await expect(generateJSON("p", accept, [down, flaky])).resolves.toBe("revenu");
  });

  it("does not set aside a model whose answer was merely unusable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const odd = provider("odd", async () => "pas de JSON");
    const ok = provider("ok", async () => '{"content": "ok"}');

    await generateJSON("p", accept, [odd, ok]);
    await generateJSON("p", accept, [odd, ok]);
    expect(odd.run).toHaveBeenCalledTimes(2);
  });

  it("uses the first provider that answers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const quota = Object.assign(new Error("quota"), { status: 429 });
    const gemini = provider("gemini", async () => Promise.reject(quota));
    const groq = provider("groq", async () => '```json\n{"content": "Bonjour"}\n```');
    const openrouter = provider("openrouter", async () => '{"content": "jamais"}');

    await expect(generateJSON("p", accept, [gemini, groq, openrouter])).resolves.toBe("Bonjour");
    expect(openrouter.run).not.toHaveBeenCalled();
  });

  it("moves on when an answer is unusable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await generateJSON("p", accept, [
      provider("a", async () => "pas de JSON"),
      provider("b", async () => '{"content": ""}'),
      provider("c", async () => '{"content": "ok"}'),
    ]);
    expect(result).toBe("ok");
  });

  it("fails clearly when every provider fails, or none is configured", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      generateJSON("p", accept, [provider("a", async () => Promise.reject(new Error("down")))]),
    ).rejects.toThrow(AIUnavailableError);
    await expect(generateJSON("p", accept, [])).rejects.toThrow(/pas configurée/);
  });
});

describe("configuredProviders", () => {
  it("follows the order Gemini, Groq, OpenRouter, skipping missing keys", () => {
    expect(configuredProviders({ OPENROUTER_API_KEY: "o", GEMINI_API_KEY: "g" }).map((p) => p.name)).toEqual([
      "gemini (gemini-flash-lite-latest)",
      "gemini (gemini-flash-latest)",
      "openrouter (openrouter/free)",
    ]);
    expect(configuredProviders({})).toEqual([]);
  });

  it("tries each model listed in *_MODEL, in order", () => {
    expect(
      configuredProviders({ GROQ_API_KEY: "k", GROQ_MODEL: " a/one , b/two ," }).map((p) => p.name),
    ).toEqual(["groq (a/one)", "groq (b/two)"]);
  });
});

describe("extractJSON and cleanTone", () => {
  it("finds the JSON object in an answer", () => {
    expect(extractJSON('Voici : {"a": 1} !')).toEqual({ a: 1 });
    expect(() => extractJSON("rien")).toThrow();
  });

  it("keeps a typed tone short, on one line, without quotes", () => {
    expect(cleanTone('  chaleureux\n"et" `drôle`  ')).toBe("chaleureux et drôle");
    expect(cleanTone("x".repeat(100))).toHaveLength(60);
    expect(cleanTone("   ")).toBe("professional");
    expect(cleanTone(undefined)).toBe("professional");
  });
});
