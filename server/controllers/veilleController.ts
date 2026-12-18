import { Request, Response } from "express";
import { Veille } from "../models/Veille.js";
import { ensureVeille } from "../services/veille/ensureVeille.js";

const content = (doc: any) => ({
  status: "ready" as const,
  week: doc.week,
  webMissing: doc.webMissing,
  summary: doc.summary,
  tips: doc.tips,
  webItems: doc.webItems,
  ideas: doc.ideas,
  style: doc.style,
  sources: doc.sources,
});

// The week's veille, started on the first request of the week. Never waits
// for the generation: the client asks again while it is "pending", and is
// shown the last ready veille ("latest") meanwhile. Reading costs nothing.
// GET /api/veille
export const getVeille = async (req: Request & { user?: any }, res: Response): Promise<void> => {
  try {
    if (!req.user.business?.sector) {
      res.json({ status: "noBusiness" });
      return;
    }
    const { veille, work } = await ensureVeille(req.user);
    work?.catch(() => {});
    if (veille.status === "ready") {
      res.json(content(veille));
      return;
    }
    const latest = await Veille.findOne({ user: req.user._id, status: "ready", week: { $lt: veille.week } })
      .sort({ week: -1 })
      .lean();
    res.json({ status: veille.status, week: veille.week, latest: latest ? content(latest) : null });
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};
