import axios from "axios";

// Free stock photos from Pixabay. Their API terms: cache results for 24 hours,
// do not hotlink (we copy the chosen photo to Cloudinary), and show where the
// results come from (done in the picker).

export type StockPhoto = {
  id: string;
  previewUrl: string;
  url: string;
  pageUrl: string;
  author: string;
  width: number;
  height: number;
};

const DAY = 86_400_000;
const cache = new Map<string, { at: number; photos: StockPhoto[] }>();

export const isStockConfigured = () => Boolean(process.env.PIXABAY_API_KEY);

export const searchStockPhotos = async (query: string): Promise<StockPhoto[]> => {
  const key = query.trim().toLowerCase();
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < DAY) return cached.photos;

  const { data } = await axios.get("https://pixabay.com/api/", {
    params: {
      key: process.env.PIXABAY_API_KEY,
      q: key.slice(0, 100),
      lang: "fr",
      image_type: "photo",
      safesearch: true,
      per_page: 12,
    },
    timeout: 15_000,
  });
  const photos: StockPhoto[] = (data?.hits ?? []).map((hit: any) => ({
    id: String(hit.id),
    previewUrl: hit.webformatURL,
    url: hit.largeImageURL || hit.webformatURL,
    pageUrl: hit.pageURL,
    author: hit.user,
    width: hit.imageWidth,
    height: hit.imageHeight,
  }));
  cache.set(key, { at: Date.now(), photos });
  // Keep the cache bounded
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return photos;
};

// Only photos Pixabay itself serves may be copied to our storage
export const isPixabayImageUrl = (url: unknown) => {
  if (typeof url !== "string") return false;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && (hostname === "pixabay.com" || hostname.endsWith(".pixabay.com"));
  } catch {
    return false;
  }
};

export const clearStockCache = () => cache.clear();
