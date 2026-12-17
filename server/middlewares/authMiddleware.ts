import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";

export const protect = async (
  req: Request & { user?: any },
  res: Response,
  next: NextFunction,
) => {
  let token;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      token = req.headers.authorization.split(" ")[1];
      const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);
      req.user = await User.findById(decoded.id).select("-password");
    } catch (error: any) {
      res
        .status(401)
        .json({ message: "Session expirée ou invalide, reconnectez-vous" });
      return;
    }
    // A valid token for an account that no longer exists (deleted)
    if (!req.user) {
      res
        .status(401)
        .json({ message: "Session expirée ou invalide, reconnectez-vous" });
      return;
    }
    next();
  } else {
    res.status(401).json({ message: "Connectez-vous pour continuer" });
  }
};
