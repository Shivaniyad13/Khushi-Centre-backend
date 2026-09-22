import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt, { SignOptions } from "jsonwebtoken";
import { query } from "../lib/db.js";

const router = Router();

router.post("/register", async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password) return res.status(400).json({ error: "Missing fields" });

  const existing = await query("SELECT id FROM admins WHERE email=$1", [email]);
  if (existing.length) return res.status(409).json({ error: "Email exists" });

  const hash = await bcrypt.hash(password, 10);
  const rows = await query(
    "INSERT INTO admins (email, password_hash, name) VALUES ($1,$2,$3) RETURNING id,email,name",
    [email, hash, name || null]
  );
  res.json(rows[0]);
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const rows = await query<{ id: number; email: string; password_hash: string }>(
    "SELECT * FROM admins WHERE email=$1",
    [email]
  );
  const admin = rows[0];
  if (!admin) return res.status(401).json({ error: "Invalid creds" });

  const ok = await bcrypt.compare(password, admin.password_hash);
  if (!ok) return res.status(401).json({ error: "Invalid creds" });

  const expiresIn = (process.env.JWT_EXPIRES_IN || "7d") as SignOptions["expiresIn"];

  const token = jwt.sign(
    { id: admin.id, email: admin.email },
    process.env.JWT_SECRET!,
    { expiresIn }
  );

  res.json({ token, admin: { id: admin.id, email: admin.email } });
});

export default router;