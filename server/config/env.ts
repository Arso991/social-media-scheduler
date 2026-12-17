// Checked before anything else is loaded: some clients (Zernio) throw an
// unclear error at import time when their key is missing.

export const isProduction = () => process.env.NODE_ENV === "production";

// The web addresses allowed to call the API (CORS), from CLIENT_URL,
// comma-separated: "https://calenpost.vercel.app,https://calenpost.com"
export const allowedOrigins = (env = process.env) =>
  (env.CLIENT_URL || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

// What would stop the server from working, in words the person deploying reads
export const envProblems = (env = process.env): string[] => {
  const problems: string[] = [];
  for (const name of ["MONGODB_URI", "JWT_SECRET", "ZERNIO_API_KEY"]) {
    if (!env[name]) problems.push(`${name} manque`);
  }
  if (env.NODE_ENV === "production") {
    if (env.JWT_SECRET && env.JWT_SECRET.length < 32) {
      problems.push("JWT_SECRET est trop court en production (32 caractères minimum : openssl rand -hex 32)");
    }
    if (allowedOrigins(env).length === 0) {
      problems.push("CLIENT_URL manque : l'adresse du site (par exemple https://calenpost.vercel.app)");
    }
  }
  if (env.SCHEDULER_MODE === "external" && !env.CRON_SECRET) {
    problems.push("CRON_SECRET manque : il est obligatoire avec SCHEDULER_MODE=external");
  }
  return problems;
};

// Where to send the browser back after connecting a network: the site the
// request came from when it is one of ours, otherwise our first site.
export const clientOrigin = (requestOrigin: string | undefined, env = process.env) => {
  const origins = allowedOrigins(env);
  if (requestOrigin && (origins.length === 0 || origins.includes(requestOrigin))) return requestOrigin;
  if (origins[0]) return origins[0];
  throw new Error("Origine du client inconnue : définissez CLIENT_URL");
};
