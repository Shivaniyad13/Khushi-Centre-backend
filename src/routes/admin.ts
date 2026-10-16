import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";

const router = Router();

const JWT_SECRET = process.env.JWT_SECRET || "khushi_super_secret_jwt_key_2026";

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

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body as {
      email?: string;
      password?: string;
    };

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const dbAdmin = await prisma.admin.findUnique({
      where: { email: email.trim() },
    });

    if (!dbAdmin) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const ok = await bcrypt.compare(password, dbAdmin.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const expiresIn = (process.env.JWT_EXPIRES_IN || "7d") as SignOptions["expiresIn"];

    const token = jwt.sign(
      { id: dbAdmin.id, email: dbAdmin.email },
      JWT_SECRET,
      { expiresIn }
    );

    res.json({ token, admin: { id: dbAdmin.id, email: dbAdmin.email } });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Authentication failed" });
  }
});

/* ---------- Partners ---------- */

router.get("/partners", requireAuth, async (req: AuthRequest, res) => {
  try {
    const status = req.query.status as string | undefined;
    const partners = await prisma.partner.findMany({
      where: status && status !== "all" ? { status } : {},
      orderBy: { createdAt: "desc" },
    });
    res.json(partners);
  } catch (err) {
    console.error("Admin fetch partners error:", err);
    res.status(500).json({ error: "Failed to fetch partners" });
  }
});

router.patch("/partners/:id", requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    const { status } = req.body as { status?: string };
    if (!status || !["pending", "approved", "rejected"].includes(status)) {
      res.status(400).json({ error: "Invalid status" });
      return;
    }
    const updated = await prisma.partner.update({
      where: { id },
      data: { status },
    });
    res.json({ success: true, partner: updated });
  } catch (err) {
    console.error("Admin update partner error:", err);
    res.status(500).json({ error: "Failed to update partner" });
  }
});

router.delete("/partners/:id", requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    await prisma.partner.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error("Admin delete partner error:", err);
    res.status(500).json({ error: "Failed to delete partner" });
  }
});

export default router;