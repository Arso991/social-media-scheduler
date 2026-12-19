import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import { allowedOrigins, isProduction } from "./config/env.js";
import authRouter from "./routes/authRoutes.js";
import socialAuthRouter from "./routes/socialAuthRoutes.js";
import { protect } from "./middlewares/authMiddleware.js";
import accountRouter from "./routes/accountRoutes.js";
import postRouter from "./routes/postRoutes.js";
import activitiesRouter from "./routes/activityLogRoutes.js";
import cronRouter from "./routes/cronRoutes.js";
import campaignRouter from "./routes/campaignRoutes.js";
import imageRouter from "./routes/imageRoutes.js";
import usageRouter from "./routes/usageRoutes.js";
import statsRouter from "./routes/statsRoutes.js";
import veilleRouter from "./routes/veilleRoutes.js";
import { linkedinCallback } from "./controllers/socialAuthController.js";
import { facebookCallback } from "./controllers/facebookAuthController.js";
import { instagramCallback } from "./controllers/instagramAuthController.js";

// The Express app alone: no database connection, scheduler or listen, so
// tests can drive it with supertest. server.ts starts everything.
const app = express();

// Behind the host's proxy (Render): the visitor's IP, for the rate limits
app.set("trust proxy", 1);
app.use(helmet());

// Only our own site may call the API from a browser. Without CLIENT_URL
// (development), any origin is accepted; in production it is required.
const origins = allowedOrigins();
app.use(
  cors({
    origin: (origin, done) => {
      if (!origin || origins.length === 0 || origins.includes(origin)) return done(null, true);
      if (!isProduction() && /^http:\/\/localhost:\d+$/.test(origin)) return done(null, true);
      done(null, false);
    },
    // Read by the composer to show how many generations there are in all
    exposedHeaders: ["X-Total-Count"],
  }),
);
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req: Request, res: Response) => {
  res.send("Server is Live!");
});

// For the host's health check: up, and connected to the database
app.get("/api/health", (_req: Request, res: Response) => {
  const db = mongoose.connection.readyState === 1;
  res.status(db ? 200 : 503).json({ ok: db });
});

// Against password guessing: 10 sign-in or sign-up attempts per 15 minutes
// and per IP. Account deletion (DELETE /me) also checks a password.
const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Trop de tentatives. Réessayez dans 15 minutes." },
  skip: () => process.env.NODE_ENV === "test",
});
app.use(["/api/auth/login", "/api/auth/register"], authLimiter);
app.delete("/api/auth/me", authLimiter);

//Auth
app.use("/api/auth", authRouter);
// Public: the networks redirect the browser here, without our JWT
app.get("/api/oauth/linkedin/callback", linkedinCallback);
app.get("/api/oauth/facebook/callback", facebookCallback);
app.get("/api/oauth/instagram/callback", instagramCallback);
app.use("/api/oauth/", protect, socialAuthRouter);
//Accounts
app.use("/api/accounts/", protect, accountRouter);
//Posts
app.use("/api/posts", protect, postRouter);
//Images (stock photos and AI images)
app.use("/api/images", protect, imageRouter);
//Campaigns
app.use("/api/campaigns", protect, campaignRouter);
//AI quota left today
app.use("/api/usage", protect, usageRouter);

// Figures of the published posts (Facebook, Instagram)
app.use("/api/stats", protect, statsRouter);
app.use("/api/veille", protect, veilleRouter);
//ActivityLog
app.use("/api/activities", protect, activitiesRouter);
//External scheduler trigger (protected by CRON_SECRET, not by user auth)
app.use("/api/cron", cronRouter);

//Global Error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).send(err?.response?.data?.message || err?.message);
});

export default app;
