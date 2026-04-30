import { Router, Request, Response } from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";

const router = Router();

const JWT_SECRET = process.env.JWT_SECRET || "im-cloud-dev-secret-change-in-prod";

// In-memory user store (replace with DB in production)
interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: "provider" | "consumer";
  solanaPubkey?: string;
  createdAt: string;
}

interface DashboardUserRecord extends UserRecord {
  // Provider-specific
  nodes: ProviderNodeRecord[];
  totalEarnings: number;
  // Consumer-specific
  totalSpent: number;
}

interface ProviderNodeRecord {
  id: string;
  pubkey: string;
  gpuModel: string;
  vramGb: number;
  performanceScore: number;
  isActive: boolean;
  reputation: number;
  tasksCompleted: number;
  totalEarnings: number;
  lastSeen: string;
}

const users: Map<string, DashboardUserRecord> = new Map();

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

  const user = users.get(payload.userId);
  if (!user) {
    return res.status(401).json({ error: "User not found" });
  }

  (req as any).userId = payload.userId;
  (req as any).userRole = user.role;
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
  for (const u of users.values()) {
    if (u.email === email) {
      return res.status(409).json({ error: "Email already registered" });
    }
  }

  const id = crypto.randomUUID();
  const user: DashboardUserRecord = {
    id,
    email,
    passwordHash: hashPassword(password),
    role,
    createdAt: new Date().toISOString(),
    nodes: [],
    totalEarnings: 0,
    totalSpent: 0,
  };

  users.set(id, user);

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

  let foundUser: DashboardUserRecord | null = null;
  for (const u of users.values()) {
    if (u.email === email) {
      foundUser = u;
      break;
    }
  }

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
  const user = users.get((req as any).userId);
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
export { users, DashboardUserRecord, ProviderNodeRecord };
