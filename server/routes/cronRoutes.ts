import { NextFunction, Request, Response, Router } from "express";
import crypto from "crypto";
import { runScheduler } from "../services/schedulerService.js";

const cronRouter = Router();

// Only the external cron service knows CRON_SECRET.
const requireCronSecret = (req: Request, res: Response, next: NextFunction) => {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(
    req.headers.authorization?.replace(/^Bearer /, "") || "",
  );
  if (
    !secret ||
    given.length !== Buffer.byteLength(secret) ||
    !crypto.timingSafeEqual(given, Buffer.from(secret))
  ) {
    res.status(401).json({ message: "Non autorisé" });
    return;
  }
  next();
};

// POST /api/cron/publish
cronRouter.post("/publish", requireCronSecret, async (_req, res) => {
  res.json(await runScheduler());
});

export default cronRouter;
