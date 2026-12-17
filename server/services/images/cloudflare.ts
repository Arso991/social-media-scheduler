import axios from "axios";

// Text-to-image with Cloudflare Workers AI (Flux Schnell), on its free daily
// allowance. The image comes back base64-encoded.
const MODEL = "@cf/black-forest-labs/flux-1-schnell";

export const isAIImageConfigured = () =>
  Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);

export const generateAIImage = async (prompt: string): Promise<Buffer> => {
  const { data } = await axios.post(
    `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${MODEL}`,
    { prompt: prompt.slice(0, 2048), steps: 6 },
    {
      headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` },
      timeout: 60_000,
    },
  );
  const image = data?.result?.image;
  if (typeof image !== "string" || !image) throw new Error("Cloudflare: no image in the answer");
  return Buffer.from(image, "base64");
};
