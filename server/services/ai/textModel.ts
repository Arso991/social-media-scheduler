import axios from "axios";
import { GoogleGenAI } from "@google/genai";

// Free AI quotas are per API key, so shared by the whole app, and they change
// without notice. Text generation therefore tries each configured provider in
// turn: Gemini, then Groq, then OpenRouter (both OpenAI-compatible).
// Providers retire model names without notice (a retired name answers 404), so
// the defaults favour aliases that follow the current model, and each *_MODEL
// may list several models, separated by commas, tried in that order.

// Defaults checked on 2026-12-17. The lite model goes first: it answers in a
// few seconds, while the full one is often overloaded on the free tier.
export const DEFAULT_MODELS = {
  gemini: "gemini-flash-lite-latest,gemini-flash-latest",
  groq: "openai/gpt-oss-120b",
  // OpenRouter's router picks whichever free model is available
  openrouter: "openrouter/free",
};

const modelList = (value: string | undefined, fallback: string) =>
  (value || fallback)
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

export class AIUnavailableError extends Error {}

// Past this, a provider counts as down and the next one is tried
const PROVIDER_TIMEOUT_MS = 15_000;

type Provider = { name: string; run: (prompt: string) => Promise<string> };

const openAICompatible =
  (url: string, apiKey: string, model: string) => async (prompt: string) => {
    const { data } = await axios.post(
      url,
      { model, messages: [{ role: "user", content: prompt }], temperature: 0.8 },
      { headers: { Authorization: `Bearer ${apiKey}` }, timeout: PROVIDER_TIMEOUT_MS },
    );
    return String(data?.choices?.[0]?.message?.content ?? "");
  };

export const configuredProviders = (env = process.env): Provider[] => {
  const providers: Provider[] = [];
  if (env.GEMINI_API_KEY) {
    // No retries inside the SDK (5 by default, with growing pauses): an
    // overloaded model would hold the user for minutes. The next model takes over.
    const ai = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY,
      httpOptions: { timeout: PROVIDER_TIMEOUT_MS, retryOptions: { attempts: 1 } },
    });
    for (const model of modelList(env.GEMINI_MODEL, DEFAULT_MODELS.gemini)) {
      providers.push({
        name: `gemini (${model})`,
        run: async (prompt) => {
          const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: { responseMimeType: "application/json" },
          });
          return response.text || "";
        },
      });
    }
  }
  if (env.GROQ_API_KEY) {
    for (const model of modelList(env.GROQ_MODEL, DEFAULT_MODELS.groq)) {
      providers.push({
        name: `groq (${model})`,
        run: openAICompatible("https://api.groq.com/openai/v1/chat/completions", env.GROQ_API_KEY, model),
      });
    }
  }
  if (env.OPENROUTER_API_KEY) {
    for (const model of modelList(env.OPENROUTER_MODEL, DEFAULT_MODELS.openrouter)) {
      providers.push({
        name: `openrouter (${model})`,
        run: openAICompatible("https://openrouter.ai/api/v1/chat/completions", env.OPENROUTER_API_KEY, model),
      });
    }
  }
  return providers;
};

// The first JSON object in a model's answer (some wrap it in ```json fences)
export const extractJSON = (text: string): unknown => {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("no JSON object in the answer");
  return JSON.parse(match[0]);
};

// Asks each provider in turn for a JSON answer; `accept` may throw to reject
// an unusable answer, which also moves on to the next provider.
// A model that just failed to answer (overloaded, too slow, retired) is set
// aside for a while: otherwise every request would wait for it again before
// reaching one that works. The pause doubles with each failure in a row, up to
// an hour, and a success clears it. An unusable answer does not count.
export const COOLDOWN_MS = 5 * 60_000;
export const MAX_COOLDOWN_MS = 60 * 60_000;
const resting = new Map<string, number>();
const failures = new Map<string, number>();
export const resetProviderHealth = () => {
  resting.clear();
  failures.clear();
};

export const generateJSON = async <T>(
  prompt: string,
  accept: (raw: unknown) => T,
  providers = configuredProviders(),
  now = Date.now,
): Promise<T> => {
  if (providers.length === 0) {
    throw new AIUnavailableError(
      "La génération par IA n'est pas configurée sur le serveur (aucune clé d'IA).",
    );
  }
  // Rested models first, those set aside last: still tried if all others fail
  const isResting = (p: Provider) => (resting.get(p.name) ?? 0) > now();
  const ordered = [...providers.filter((p) => !isResting(p)), ...providers.filter(isResting)];

  for (const provider of ordered) {
    let text: string;
    try {
      text = await provider.run(prompt);
      resting.delete(provider.name);
      failures.delete(provider.name);
    } catch (error: any) {
      const count = (failures.get(provider.name) ?? 0) + 1;
      failures.set(provider.name, count);
      const pause = Math.min(COOLDOWN_MS * 2 ** (count - 1), MAX_COOLDOWN_MS);
      resting.set(provider.name, now() + pause);
      const status = error?.response?.status ?? error?.status;
      console.error(
        `IA : ${provider.name} a échoué${status ? ` (${status})` : ""}, mis de côté ${Math.round(pause / 60_000)} min`,
        error?.message || error,
      );
      continue;
    }
    try {
      return accept(extractJSON(text));
    } catch (error: any) {
      console.error(`IA : réponse inutilisable de ${provider.name}`, error?.message || error);
    }
  }
  throw new AIUnavailableError(
    "L'IA est indisponible pour le moment (quota atteint ou service en panne). Réessayez plus tard.",
  );
};

// A tone typed by the user goes into the prompt: keep it short and on one line.
export const cleanTone = (tone: unknown, fallback = "professional") => {
  if (typeof tone !== "string") return fallback;
  const clean = tone.replace(/["`\s]+/g, " ").trim().slice(0, 60);
  return clean || fallback;
};
