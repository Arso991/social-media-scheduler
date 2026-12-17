import "dotenv/config";
import { envProblems } from "./config/env.js";

// Before importing the rest: refuse to start, and say why, rather than
// failing later on the first request
const problems = envProblems();
if (problems.length) {
  console.error(`Configuration incomplète :\n- ${problems.join("\n- ")}`);
  process.exit(1);
}

const { default: connectDB } = await import("./config/db.js");
const { default: app } = await import("./app.js");
const { initScheduler } = await import("./services/schedulerService.js");
const { isLinkedInConfigured } = await import("./services/providers/linkedin.js");
const { configuredProviders } = await import("./services/ai/textModel.js");
const { isAIImageConfigured } = await import("./services/images/cloudflare.js");
const { isStockConfigured } = await import("./services/images/pixabay.js");

const port = process.env.PORT || 3000;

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
