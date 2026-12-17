import { Request, Response } from "express";
import { User } from "../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { deleteUserAndData } from "../services/accountDeletion.js";
import { cleanBusiness, InvalidBusinessError } from "../services/ai/businessContext.js";

const generateToken = (id: string) => {
  return jwt.sign({ id }, process.env.JWT_SECRET!, {
    expiresIn: "30d",
  });
};

// Register user
//POST /api/auth/register
export const registerUser = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { name, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      res.status(400).json({ message: "Un compte existe déjà avec cet e-mail" });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      onboardingDone: false,
    });
    if (user) {
      res
        .status(201)
        .json({ data: user, token: generateToken(user._id.toString()) });
    } else {
      res.status(400).json({ message: "Informations d'inscription invalides" });
    }
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Login user
//POST /api/auth/login
export const loginUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (user && (await bcrypt.compare(password, user.password))) {
      res.json({ data: user, token: generateToken(user._id.toString()) });
    } else {
      res.status(401).json({ message: "E-mail ou mot de passe incorrect" });
    }
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// The signed-in user, fresh from the database
//GET /api/auth/me
export const getMe = (req: Request & { user?: any }, res: Response) => {
  res.json(req.user);
};

// Update what the user may change themselves: their business, and the end
// of onboarding (which can only be finished, not restarted)
//PATCH /api/auth/me  { business?: { sector?, description? }, onboardingDone?: true }
export const updateMe = async (req: Request & { user?: any }, res: Response): Promise<void> => {
  try {
    const { business, onboardingDone } = req.body ?? {};
    const update: Record<string, unknown> = {};
    if (business !== undefined) update.business = cleanBusiness(business);
    if (onboardingDone === true) update.onboardingDone = true;

    const user = await User.findByIdAndUpdate(req.user._id, update, {
      returnDocument: "after",
    }).select("-password");
    res.json(user);
  } catch (error: any) {
    if (error instanceof InvalidBusinessError) {
      res.status(400).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Delete the signed-in user's account and all their data
//DELETE /api/auth/me  { password }
export const deleteMe = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    const { password } = req.body ?? {};
    if (!password) {
      res.status(400).json({ message: "Confirmez avec votre mot de passe" });
      return;
    }
    const user = await User.findById(req.user._id);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      res.status(401).json({ message: "Mot de passe incorrect" });
      return;
    }

    await deleteUserAndData(user._id);
    res.status(204).end();
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};
