import { Request, Response } from "express";
import { getUsage } from "../services/aiQuota.js";

// What the user has left of today's AI quota
// GET /api/usage
export const getAIUsage = async (req: Request & { user?: any }, res: Response): Promise<void> => {
  try {
    res.json(await getUsage(req.user._id));
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};
