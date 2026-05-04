import { Router, Request, Response } from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { db } from "../db";

const router = Router();

const JWT_SECRET = config.jwtSecret;

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function generateToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: "7d" });
}

function verifyToken(token: string): { userId: string } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { userId: string };
  } catch {
    return null;
  }
}

// Auth middleware
export function authMiddleware(req: Request, res: Response, next: Function) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const token = authHeader.slice(7);
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  const user = db.getUserById(payload.userId);
  if (!user) {
    return res.status(401).json({ error: "User not found" });
  }

  (req as any).userId = payload.userId;
  (req as any).userRole = user.role;
  next();
}

// Optional auth — sets userId if token present, but doesn't reject if missing
export function optionalAuthMiddleware(req: Request, _res: Response, next: Function) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const payload = verifyToken(token);
    if (payload) {
      const user = db.getUserById(payload.userId);
      if (user) {
        (req as any).userId = payload.userId;
        (req as any).userRole = user.role;
      }
    }
  }
  next();
}

// Register
router.post("/register", (req: Request, res: Response): any => {
  const { email, password, role } = req.body;

  if (!email || !password || !role) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  if (!["provider", "consumer"].includes(role)) {
    return res.status(400).json({ error: "Role must be 'provider' or 'consumer'" });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  }

  // Check if email already exists
  const existing = db.getUserByEmail(email);
  if (existing) {
    return res.status(409).json({ error: "Email already registered" });
  }

  const id = crypto.randomUUID();
  const user = db.createUser({
    id,
    email,
    passwordHash: hashPassword(password),
    role,
    totalEarnings: 0,
    totalSpent: 0,
    createdAt: new Date().toISOString(),
  });

  const token = generateToken(id);
  return res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    },
  });
});

// Login
router.post("/login", (req: Request, res: Response): any => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Missing email or password" });
  }

  const foundUser = db.getUserByEmail(email);
  if (!foundUser || foundUser.passwordHash !== hashPassword(password)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const token = generateToken(foundUser.id);
  return res.json({
    token,
    user: {
      id: foundUser.id,
      email: foundUser.email,
      role: foundUser.role,
      createdAt: foundUser.createdAt,
    },
  });
});

// Get current user
router.get("/me", authMiddleware, (req: Request, res: Response): any => {
  const user = db.getUserById((req as any).userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  return res.json({
    id: user.id,
    email: user.email,
    role: user.role,
    solanaPubkey: user.solanaPubkey,
    createdAt: user.createdAt,
  });
});

export default router;
