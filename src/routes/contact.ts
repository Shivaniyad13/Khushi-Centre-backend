import { Router } from "express";
import { query } from "../lib/db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// public: contact form submit
router.post("/", async (req, res) => {
  const { name, email, phone, subject, message } = req.body;
  if (!name || !email || !message) {
    return res.status(400).json({ error: "name, email, message required" });
  }

  const rows = await query(
    `INSERT INTO contacts (name, email, phone, subject, message)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [name, email, phone || null, subject || null, message]
  );
  res.json(rows[0]);
});

// admin: list all
router.get("/", requireAuth, async (_req, res) => {
  const rows = await query("SELECT * FROM contacts ORDER BY created_at DESC");
  res.json(rows);
});

// admin: mark as read/replied
router.patch("/:id/status", requireAuth, async (req, res) => {
  const { status } = req.body;
  const rows = await query(
    "UPDATE contacts SET status=$1 WHERE id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json(rows[0]);
});

// admin: delete
router.delete("/:id", requireAuth, async (req, res) => {
  await query("DELETE FROM contacts WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

export default router;