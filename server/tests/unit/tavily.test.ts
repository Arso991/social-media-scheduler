import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import { searchWeb } from "../../services/veille/tavily.js";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, true);

describe("searchWeb", () => {
  beforeEach(() => {
    process.env.TAVILY_API_KEY = "tvly-test";
    mockedAxios.post.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    delete process.env.TAVILY_API_KEY;
    vi.restoreAllMocks();
  });

  it("asks Tavily for a basic search and keeps https results", async () => {
    mockedAxios.post.mockResolvedValueOnce({
      data: {
        results: [
          { title: "A", url: "https://a.fr/x", content: "c", published_date: "2026-12-15" },
          { title: "B", url: "http://b.fr", content: "d" },
          { title: "C", url: "https://", content: "e" },
          { title: "D", url: "https://bad url.fr/x", content: "f" },
        ],
      },
    });

    expect(await searchWeb("q", "news")).toEqual([
      { title: "A", url: "https://a.fr/x", content: "c", publishedAt: "2026-12-15" },
    ]);
    const [url, body, config] = mockedAxios.post.mock.calls[0];
    expect(url).toBe("https://api.tavily.com/search");
    expect(body).toEqual(expect.objectContaining({ query: "q", topic: "news", search_depth: "basic", max_results: 6 }));
    expect(config).toMatchObject({ headers: { Authorization: "Bearer tvly-test" } });
  });

  it("searches news of the last week, general content of the last month", async () => {
    mockedAxios.post.mockResolvedValue({ data: { results: [] } });

    await searchWeb("q", "news");
    await searchWeb("q", "general");

    expect(mockedAxios.post.mock.calls[0][1]).toMatchObject({ time_range: "week" });
    expect(mockedAxios.post.mock.calls[1][1]).toMatchObject({ time_range: "month" });
  });

  it("returns null without a key, without calling Tavily", async () => {
    delete process.env.TAVILY_API_KEY;

    expect(await searchWeb("q", "news")).toBeNull();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("returns null when the quota is used up", async () => {
    mockedAxios.post.mockRejectedValueOnce(Object.assign(new Error("limit"), { response: { status: 432 } }));

    expect(await searchWeb("q", "news")).toBeNull();
  });
});
