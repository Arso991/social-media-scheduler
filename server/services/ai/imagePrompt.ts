import { generateJSON } from "./textModel.js";

// The user reads and edits the image description in French, but the image
// model (Flux Schnell) understands English far better. Translate just before
// generating. This call does not count in the user's AI quota, and if it
// fails the French text goes as is: a less faithful image beats no image.
export const MAX_IMAGE_PROMPT = 1000;

export const toEnglishImagePrompt = async (
  description: string,
  translate: typeof generateJSON = generateJSON,
): Promise<string> => {
  const text = description.trim().slice(0, MAX_IMAGE_PROMPT);
  try {
    const english = await translate(
      `Turn this image description, probably written in French, into a prompt in English for an image generator: """${text}""".
Keep every detail asked for (subject, colours, place, mood, framing). Add photographic detail only where it helps. Never ask for text, letters or logos in the image.
Answer with JSON only: {"prompt": the English prompt}`,
      (raw: any) => {
        const prompt = typeof raw?.prompt === "string" ? raw.prompt.trim() : "";
        if (!prompt) throw new Error("empty prompt");
        return prompt;
      },
    );
    return typeof english === "string" && english ? english : text;
  } catch (error: any) {
    console.error("Image IA : traduction impossible, description envoyée telle quelle", error?.message);
    return text;
  }
};
