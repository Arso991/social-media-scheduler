import { AIUnavailableError, cleanTone, generateJSON } from "./textModel.js";
import { businessContext, type Business } from "./businessContext.js";

export { AIUnavailableError };

export type PlannedPost = { phase: string; angle: string; content: string };
export type CampaignPlan = { title: string; posts: PlannedPost[] };

export const PHASES = ["teasing", "value", "proof", "cta"] as const;

// Keeps whatever the model returned usable: exactly `count` posts, known
// phases, no empty text. Throws when there is not enough to work with.
export const normalizePlan = (raw: unknown, count: number, fallbackTitle: string): CampaignPlan => {
  const data = (raw ?? {}) as { title?: unknown; posts?: unknown };
  const posts = (Array.isArray(data.posts) ? data.posts : [])
    .map((p: any) => ({
      phase: PHASES.includes(p?.phase) ? p.phase : "value",
      angle: typeof p?.angle === "string" ? p.angle.trim() : "",
      content: typeof p?.content === "string" ? p.content.trim() : "",
    }))
    .filter((p) => p.content.length > 0)
    .slice(0, count);

  if (posts.length < count) {
    throw new AIUnavailableError(
      `L'IA n'a rédigé que ${posts.length} post(s) sur ${count}. Réessayez dans un instant.`,
    );
  }
  const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : fallbackTitle;
  return { title: title.slice(0, 120), posts };
};

const platformRules = (platforms: string[]) => {
  const rules = [];
  if (platforms.includes("twitter")) rules.push("Each post must fit in 280 characters, hashtags included.");
  if (platforms.includes("instagram")) rules.push("Posts will go with a picture on Instagram: write captions.");
  return rules.join(" ");
};

export const planCampaign = async (input: {
  topic: string;
  tone?: string;
  platforms: string[];
  count: number;
  weeks: number;
  business?: Business | null;
}): Promise<CampaignPlan> => {
  const prompt = `You are a social media strategist. Plan a themed campaign and write every post.
Campaign topic, from the user: """${input.topic}"""
Networks: ${input.platforms.join(", ")}. Duration: ${input.weeks} week(s). Number of posts: exactly ${input.count}.
Tone: ${cleanTone(input.tone)}.
${businessContext(input.business)}
Build an editorial arc in this order, in proportion to the number of posts:
- "teasing": raise curiosity before the main announcement;
- "value": useful content, advice, behind the scenes;
- "proof": testimonial, result, social proof (never invent names or figures: write it as a template with [brackets] the user will fill);
- "cta": a clear call to action.
Each post must stand on its own, vary its opening line, and include 2 to 4 relevant hashtags. ${platformRules(input.platforms)}
Write the title and the posts in French, unless the topic explicitly asks for another language.
Answer with JSON only: {"title": string, "posts": [{"phase": "teasing"|"value"|"proof"|"cta", "angle": short summary of the post, "content": the full post}]}`;

  return generateJSON(prompt, (raw) =>
    normalizePlan(raw, input.count, input.topic.slice(0, 80)),
  );
};
