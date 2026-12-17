import { Router } from "express";
import {
  deleteMe,
  getMe,
  loginUser,
  registerUser,
  updateMe,
} from "../controllers/authController.js";
import { protect } from "../middlewares/authMiddleware.js";

const authRouter = Router();

authRouter.post("/register", registerUser);
authRouter.post("/login", loginUser);
authRouter.get("/me", protect, getMe);
authRouter.patch("/me", protect, updateMe);
authRouter.delete("/me", protect, deleteMe);

export default authRouter;
