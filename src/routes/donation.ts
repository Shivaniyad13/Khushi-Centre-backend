import { Router, type Request, type Response } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import type { Donation } from "../types/donation.js";

const router = Router();

const dataDir = path.join(process.cwd(), "data");
const jsonFilePath = path.join(dataDir, "donation.json");

/* ---------- Multer Setup for FormData / Screenshots ---------- */
const uploadDir = path.join(process.cwd(), "public", "uploads", "payment-screenshots");
const uploadDirAlt = path.join(process.cwd(), "uploads", "payment-screenshots");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
if (!fs.existsSync(uploadDirAlt)) {
  fs.mkdirSync(uploadDirAlt, { recursive: true });
}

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
  limits: { fileSize: 10 * 1024 * 1024 },
});

interface DonationData {
  donations: Donation[];
}

function readDonationData(): DonationData {
  try {
    if (!fs.existsSync(jsonFilePath)) {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const initial: DonationData = { donations: [] };
      fs.writeFileSync(jsonFilePath, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const raw = fs.readFileSync(jsonFilePath, "utf-8");
    return JSON.parse(raw) as DonationData;
  } catch (err) {
    console.error("Error reading donation.json:", err);
    return { donations: [] };
  }
}

function writeDonationData(data: DonationData): void {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(jsonFilePath, JSON.stringify(data, null, 2), "utf-8");
}

/* ---------- 1. POST /api/donation (Public) ---------- */
router.post(
  "/",
  upload.any(),
  (req: Request, res: Response): void => {
    try {
      const body = (req.body || {}) as {
        donorName?: string;
        name?: string;
        email?: string;
        phone?: string;
        amount?: number | string;
        currency?: string;
        purpose?: string;
        campaign?: string;
        paymentId?: string;
        status?: "pending" | "success" | "failed";
      };

      const {
        donorName,
        name,
        email,
        phone,
        amount,
        currency,
        purpose,
        campaign,
        paymentId,
        status,
      } = body;

      const finalName = (donorName || name || "").trim();
      if (!finalName) {
        res.status(400).json({ error: "Donor name is required" });
        return;
      }

      const numAmount = Number(amount);
      if (!Number.isFinite(numAmount) || numAmount <= 0) {
        res.status(400).json({ error: "A valid positive donation amount is required" });
        return;
      }

      const validStatus: "pending" | "success" | "failed" =
        status && ["pending", "success", "failed"].includes(status) ? status : "pending";

      const newDonation: Donation = {
        id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
        donorName: finalName,
        email: (email || "").trim(),
        phone: phone ? phone.trim() : undefined,
        amount: numAmount,
        currency: currency || "INR",
        purpose: purpose || campaign || undefined,
        paymentId: paymentId || undefined,
        status: validStatus,
        createdAt: new Date().toISOString(),
      };

      const data = readDonationData();
      data.donations.unshift(newDonation); // latest first
      writeDonationData(data);

      res.status(201).json({ success: true, donation: newDonation });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to record donation";
      res.status(500).json({ error: msg });
    }
  }
);

/* ---------- 2. GET /api/donation/stats (Protected) ---------- */
router.get("/stats", requireAuth, (_req: AuthRequest, res: Response): void => {
  try {
    const data = readDonationData();
    const donations = data.donations;

    const now = new Date();
    const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}`;

    let totalAmount = 0;
    let thisMonthAmount = 0;
    let thisMonthCount = 0;

    const statusBreakdown = {
      pending: 0,
      success: 0,
      failed: 0,
    };

    donations.forEach((d) => {
      const isSuccess = d.status === "success";
      if (isSuccess) {
        totalAmount += d.amount;
      }

      if (d.status in statusBreakdown) {
        statusBreakdown[d.status]++;
      }

      const dDate = new Date(d.createdAt);
      const dYearMonth = `${dDate.getFullYear()}-${String(dDate.getMonth() + 1).padStart(
        2,
        "0"
      )}`;

      if (dYearMonth === currentYearMonth) {
        thisMonthCount++;
        if (isSuccess) {
          thisMonthAmount += d.amount;
        }
      }
    });

    res.json({
      totalAmount,
      totalCount: donations.length,
      thisMonthAmount,
      thisMonthCount,
      statusBreakdown,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch donation statistics" });
  }
});

/* ---------- 3. GET /api/donation (Protected: List all) ---------- */
router.get("/", requireAuth, (_req: AuthRequest, res: Response): void => {
  try {
    const data = readDonationData();
    res.json(data.donations);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch donations" });
  }
});

/* ---------- 4. PATCH /api/donation/:id (Protected: Update status) ---------- */
router.patch("/:id", requireAuth, (req: AuthRequest, res: Response): void => {
  try {
    const { id } = req.params;
    const { status } = req.body as { status?: "pending" | "success" | "failed" };

    if (!status || !["pending", "success", "failed"].includes(status)) {
      res.status(400).json({ error: "Valid status ('pending' | 'success' | 'failed') is required" });
      return;
    }

    const data = readDonationData();
    const target = data.donations.find((d) => d.id === id);

    if (!target) {
      res.status(404).json({ error: "Donation record not found" });
      return;
    }

    target.status = status;
    writeDonationData(data);

    res.json({ success: true, donation: target });
  } catch (err) {
    res.status(500).json({ error: "Failed to update donation status" });
  }
});

/* ---------- 5. DELETE /api/donation/:id (Protected) ---------- */
router.delete("/:id", requireAuth, (req: AuthRequest, res: Response): void => {
  try {
    const { id } = req.params;
    const data = readDonationData();
    const index = data.donations.findIndex((d) => d.id === id);

    if (index === -1) {
      res.status(404).json({ error: "Donation record not found" });
      return;
    }

    data.donations.splice(index, 1);
    writeDonationData(data);

    res.json({ success: true, message: "Donation record deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete donation record" });
  }
});

export default router;
