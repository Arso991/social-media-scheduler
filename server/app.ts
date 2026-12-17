import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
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
import { linkedinCallback } from "./controllers/socialAuthController.js";

// The Express app alone: no database connection, scheduler or listen, so
// tests can drive it with supertest. server.ts starts everything.
const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (_req: Request, res: Response) => {
  res.send("Server is Live!");
});

//Auth
app.use("/api/auth", authRouter);
// Public: LinkedIn redirects the browser here, without our JWT
app.get("/api/oauth/linkedin/callback", linkedinCallback);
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
