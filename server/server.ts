import "dotenv/config";
import connectDB from "./config/db.js";
import app from "./app.js";
import { initScheduler } from "./services/schedulerService.js";
import { isLinkedInConfigured } from "./services/providers/linkedin.js";
import { configuredProviders } from "./services/ai/textModel.js";
import { isAIImageConfigured } from "./services/images/cloudflare.js";
import { isStockConfigured } from "./services/images/pixabay.js";

const port = process.env.PORT || 3000;

// Sessions are signed and checked with it: refuse to start without it.
if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is missing in server/.env");
  process.exit(1);
}

// LinkedIn falls back to Zernio silently when its variables are missing:
// say which one is in use, and catch a bad encryption key before anyone
// goes through LinkedIn's consent screen for nothing.
if (isLinkedInConfigured()) {
  if (!/^[0-9a-f]{64}$/i.test(process.env.TOKEN_ENCRYPTION_KEY || "")) {
    console.error(
      "TOKEN_ENCRYPTION_KEY is missing or invalid in server/.env (generate it with: openssl rand -hex 32)",
    );
    process.exit(1);
  }
  console.log("LinkedIn: direct connection (LinkedIn API)");
} else {
  console.log(
    "LinkedIn: through Zernio (set LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET and LINKEDIN_REDIRECT_URI to connect directly)",
  );
}

const aiProviders = configuredProviders().map((p) => p.name);
console.log(`AI text: ${aiProviders.length ? aiProviders.join(" → ") : "none (set GEMINI_API_KEY, GROQ_API_KEY or OPENROUTER_API_KEY)"}`);
console.log(
  `Images: stock photos ${isStockConfigured() ? "on" : "off (PIXABAY_API_KEY)"}, AI images ${isAIImageConfigured() ? "on" : "off (CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN)"}`,
);

await connectDB();
initScheduler();

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});
