import { Router } from "express";
import {
  generateAuthUrl,
  syncAccount,
} from "../controllers/socialAuthController.js";
import { choosePage, listPendingPages } from "../controllers/facebookAuthController.js";

const socialAuthRouter = Router();

socialAuthRouter.get("/facebook/pages/:pendingId", listPendingPages);
socialAuthRouter.post("/facebook/pages/:pendingId", choosePage);
socialAuthRouter.get("/:platform/url", generateAuthUrl);
socialAuthRouter.get("/sync", syncAccount);

export default socialAuthRouter;
