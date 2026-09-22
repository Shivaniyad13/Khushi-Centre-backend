import { Router, type Request, type Response } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { query } from "../lib/db.js";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";

const router = Router();

interface Donation {
  id: number;
  donor_name: string;
  email: string | null;
  phone: string | null;
  campaign: string | null;
  amount: string;
  message: string | null;
  screenshot_url: string | null;
  status: string;
  created_at: string;
}

/* ---------- Multer Setup ---------- */
const uploadDir = path.join(process.cwd(), "uploads", "payment-screenshots");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/png", "image/jpeg", "image/jpg"];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error("Only PNG, JPG, JPEG allowed"));
      return;
    }
    cb(null, true);
  },
});

/* ---------- Create Donation ---------- */
router.post(
  "/",
  upload.single("screenshot"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { name, email, phone, campaign, amount, message } = req.body as {
        name?: string;
        email?: string;
        phone?: string;
        campaign?: string;
        amount?: string;
        message?: string;
      };

      if (!name || !amount) {
        res.status(400).json({ error: "Name and amount required" });
        return;
      }

      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        res.status(400).json({ error: "Valid amount required" });
        return;
      }

      const screenshot_url = req.file
        ? `/uploads/payment-screenshots/${req.file.filename}`
        : null;

      const rows = await query<Donation>(
        `INSERT INTO donations 
         (donor_name, email, phone, campaign, amount, message, screenshot_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          name,
          email || null,
          phone || null,
          campaign || null,
          numericAmount,
          message || null,
          screenshot_url,
        ]
      );

      res.status(201).json({ success: true, donation: rows[0] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Donation failed";
      console.error("Donation error:", err);
      res.status(500).json({ error: msg });
    }
  }
);

/* ---------- Get All Donations (Admin) ---------- */
router.get(
  "/",
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const rows = await query<Donation>(
        "SELECT * FROM donations ORDER BY created_at DESC"
      );
      res.json(rows);
    } catch {
      res.status(500).json({ error: "Failed to fetch donations" });
    }
  }
);


/* ---------- Update Donation Status (Admin) ---------- */
router.patch(
  "/:id/status",
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { status } = req.body as { status?: string };

      const allowed = ["pending", "verified", "rejected"];
      if (!status || !allowed.includes(status)) {
        res.status(400).json({ error: "Invalid status" });
        return;
      }

      const rows = await query<Donation>(
        `UPDATE donations SET status = $1 WHERE id = $2 RETURNING *`,
        [status, id]
      );

      if (rows.length === 0) {
        res.status(404).json({ error: "Donation not found" });
        return;
      }

      res.json({ success: true, donation: rows[0] });
    } catch {
      res.status(500).json({ error: "Failed to update status" });
    }
  }
);

export default router;