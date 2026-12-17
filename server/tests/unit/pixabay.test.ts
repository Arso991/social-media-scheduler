import { beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import { clearStockCache, isPixabayImageUrl, searchStockPhotos } from "../../services/images/pixabay.js";

describe("searchStockPhotos", () => {
  beforeEach(() => clearStockCache());

  it("maps the results and caches the search for a day", async () => {
    const get = vi.spyOn(axios, "get").mockResolvedValue({
      data: {
        hits: [
          {
            id: 1,
            webformatURL: "https://pixabay.com/get/a_640.jpg",
            largeImageURL: "https://pixabay.com/get/a_1280.jpg",
            pageURL: "https://pixabay.com/photos/a-1/",
            user: "Ama",
            imageWidth: 1280,
            imageHeight: 853,
          },
        ],
      },
    });

    const first = await searchStockPhotos("Café ");
    await searchStockPhotos("café");

    expect(first).toEqual([
      {
        id: "1",
        previewUrl: "https://pixabay.com/get/a_640.jpg",
        url: "https://pixabay.com/get/a_1280.jpg",
        pageUrl: "https://pixabay.com/photos/a-1/",
        author: "Ama",
        width: 1280,
        height: 853,
      },
    ]);
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe("isPixabayImageUrl", () => {
  it("accepts only Pixabay's own https URLs", () => {
    expect(isPixabayImageUrl("https://pixabay.com/get/a.jpg")).toBe(true);
    expect(isPixabayImageUrl("https://cdn.pixabay.com/photo/a.jpg")).toBe(true);
    expect(isPixabayImageUrl("http://pixabay.com/get/a.jpg")).toBe(false);
    expect(isPixabayImageUrl("https://pixabay.com.evil.io/a.jpg")).toBe(false);
    expect(isPixabayImageUrl("https://example.com/a.jpg")).toBe(false);
    expect(isPixabayImageUrl(42)).toBe(false);
  });
});
