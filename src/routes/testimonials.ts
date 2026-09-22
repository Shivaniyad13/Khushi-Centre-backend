import { Router } from "express";
import { query } from "../lib/db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post("/", async (req, res) => {
  const { name, message } = req.body;
  if (!name || !message) return res.status(400).json({ error: "Missing fields" });
  const rows = await query(
    "INSERT INTO testimonials (name,message) VALUES ($1,$2) RETURNING *",
    [name, message]
  );
  res.json(rows[0]);
});

router.get("/", async (_req, res) => {
  const rows = await query(
    "SELECT * FROM testimonials WHERE approved=true ORDER BY created_at DESC"
  );
  res.json(rows);
});

router.patch("/:id/approve", requireAuth, async (req, res) => {
  const rows = await query(
    "UPDATE testimonials SET approved=true WHERE id=$1 RETURNING *",
    [req.params.id]
  );
  res.json(rows[0]);
});

export default router;