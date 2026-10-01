import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";

const router = Router();

const DEFAULT_ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@khushicentre.in";
const DEFAULT_ADMIN_PASS = process.env.ADMIN_PASSWORD || "admin123";
const JWT_SECRET = process.env.JWT_SECRET || "khushi_super_secret_jwt_key_2026";

/* ---------- POST /api/admin/register ---------- */
router.post("/register", async (req, res) => {
  try {
    const { email, password, name } = req.body as {
      email?: string;
      password?: string;
      name?: string;
    };

    if (!email || !password) {
      return res.status(400).json({ error: "Missing fields" });
    }

    const existing = await prisma.admin.findUnique({
      where: { email: email.trim() },
    });

    if (existing) {
      return res.status(409).json({ error: "Email exists" });
    }

    const hash = await bcrypt.hash(password, 10);
    const newAdmin = await prisma.admin.create({
      data: {
        email: email.trim(),
        passwordHash: hash,
        name: name ? name.trim() : null,
      },
    });

    res.json({ id: newAdmin.id, email: newAdmin.email, name: newAdmin.name });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ error: "Database error" });
  }
});

/* ---------- POST /api/admin/login ---------- */
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body as {
      email?: string;
      password?: string;
    };

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    let adminFound: { id: string; email: string } | null = null;

    const dbAdmin = await prisma.admin.findUnique({
      where: { email: email.trim() },
    });

    if (dbAdmin) {
      const ok = await bcrypt.compare(password, dbAdmin.passwordHash);
      if (ok) {
        adminFound = { id: dbAdmin.id, email: dbAdmin.email };
      }
    }

    if (!adminFound) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const expiresIn = (process.env.JWT_EXPIRES_IN || "7d") as SignOptions["expiresIn"];

    const token = jwt.sign(
      { id: adminFound.id, email: adminFound.email },
      JWT_SECRET,
      { expiresIn }
    );

    res.json({ token, admin: { id: adminFound.id, email: adminFound.email } });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Authentication failed" });
  }
});

export default router;