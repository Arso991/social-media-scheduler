import axios from "axios";

// One web search result, as the veille uses it
export type WebResult = { title: string; url: string; content: string; publishedAt: string | null };

const ENDPOINT = "https://api.tavily.com/search";

// Only valid https addresses are kept: they are shown as links
const isHttps = (url: unknown) => {
  if (typeof url !== "string") return false;
  try {
    return new URL(url).protocol === "https:" && !/\s/.test(url);
  } catch {
    return false;
  }
};

// Searches the web with Tavily: the sector's news of the week, or content of
// the month. Always a basic search (1 credit; the free plan has 1,000 a
// month). null: search unavailable (no key, quota used up, Tavily down), the
// veille is then made without web content.
export const searchWeb = async (query: string, topic: "news" | "general"): Promise<WebResult[] | null> => {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return null;
  try {
    const { data } = await axios.post(
      ENDPOINT,
      {
        query,
        topic,
        search_depth: "basic",
        max_results: 6,
        time_range: topic === "news" ? "week" : "month",
        include_answer: false,
      },
      { headers: { Authorization: `Bearer ${key}` }, timeout: 15_000 },
    );
    const results: any[] = Array.isArray(data?.results) ? data.results : [];
    return results
      .filter((r) => isHttps(r?.url) && typeof r?.title === "string")
      .map((r) => ({
        title: r.title.trim(),
        url: r.url,
        content: typeof r.content === "string" ? r.content.slice(0, 500) : "",
        publishedAt: typeof r.published_date === "string" ? r.published_date : null,
      }));
  } catch (error: any) {
    const status = error?.response?.status;
    console.error(`Tavily : recherche indisponible${status ? ` (${status})` : ""}`, error?.message);
    return null;
  }
};
