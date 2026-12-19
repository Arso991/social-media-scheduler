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
const { isFacebookConfigured } = await import("./services/providers/facebook.js");
const { isInstagramConfigured } = await import("./services/providers/instagram.js");
const { configuredProviders } = await import("./services/ai/textModel.js");
const { isAIImageConfigured } = await import("./services/images/cloudflare.js");
const { isStockConfigured } = await import("./services/images/pixabay.js");

const port = process.env.PORT || 3000;

// LinkedIn, Facebook and Instagram fall back to Zernio silently when their variables are
// missing: say which one is in use, and catch a bad encryption key before
// anyone goes through a consent screen for nothing.
const direct = [
  {
    name: "LinkedIn",
    on: isLinkedInConfigured(),
    vars: "LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET and LINKEDIN_REDIRECT_URI",
  },
  {
    name: "Facebook",
    on: isFacebookConfigured(),
    vars: "FACEBOOK_APP_ID, FACEBOOK_APP_SECRET and FACEBOOK_REDIRECT_URI",
  },
  {
    name: "Instagram",
    on: isInstagramConfigured(),
    vars: "INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET and INSTAGRAM_REDIRECT_URI",
  },
];
if (direct.some((d) => d.on) && !/^[0-9a-f]{64}$/i.test(process.env.TOKEN_ENCRYPTION_KEY || "")) {
  console.error(
    "TOKEN_ENCRYPTION_KEY is missing or invalid in server/.env (generate it with: openssl rand -hex 32)",
  );
  process.exit(1);
}
for (const d of direct) {
  console.log(
    d.on
      ? `${d.name}: direct connection (${d.name} API)`
      : `${d.name}: through Zernio (set ${d.vars} to connect directly)`,
  );
}

const aiProviders = configuredProviders().map((p) => p.name);
console.log(`AI text: ${aiProviders.length ? aiProviders.join(" → ") : "none (set GEMINI_API_KEY, GROQ_API_KEY or OPENROUTER_API_KEY)"}`);
console.log(
  `Images: stock photos ${isStockConfigured() ? "on" : "off (PIXABAY_API_KEY)"}, AI images ${isAIImageConfigured() ? "on" : "off (CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN)"}`,
);

await connectDB();
const { migrateGenerationPosts } = await import("./migrations/generationPosts.js");
const migrated = await migrateGenerationPosts();
if (migrated) console.log(`Generations: ${migrated} linked post(s) moved to the new list`);
const { disconnectLegacyInstagram } = await import("./migrations/instagramLogin.js");
const legacyInstagram = await disconnectLegacyInstagram();
if (legacyInstagram) console.log(`Instagram: ${legacyInstagram} account(s) to connect again with Instagram Login`);
initScheduler();

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});
