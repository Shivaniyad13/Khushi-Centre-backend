import { Router, type Request, type RequestHandler, type Response } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";

const router = Router();

/* ---------- Multer Setup for FormData / Screenshots ---------- */
const uploadDir = path.join(process.cwd(), "public", "uploads", "payment-screenshots");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext =
      file.mimetype === "image/png"
        ? ".png"
        : file.mimetype === "image/webp"
          ? ".webp"
          : ".jpg";
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (allowedTypes.has(file.mimetype)) cb(null, true);
    else cb(new Error("Upload a JPG, PNG, or WebP payment screenshot"));
  },
});

const uploadScreenshot: RequestHandler = (req, res, next) => {
  upload.single("screenshot")(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "Screenshot must be 5 MB or smaller" });
      return;
    }

    res.status(400).json({
      error: err instanceof Error ? err.message : "Invalid screenshot upload",
    });
  });
};

/* Helper function to format Prisma Donation model to frontend expected shape */
function formatDonation(donation: {
  id: string;
  donorName: string;
  email: string | null;
  phone: string | null;
  amount: number;
  currency: string;
  purpose: string | null;
  campaign: string | null;
  paymentId: string | null;
  screenshotUrl: string | null;
  status: string | null;
  createdAt: Date | null;
}) {
  const statusLower = (donation.status || "pending").toLowerCase();
  const validStatus: "pending" | "success" | "failed" =
    statusLower === "verified" || statusLower === "success"
      ? "success"
      : statusLower === "rejected" || statusLower === "failed"
      ? "failed"
      : "pending";

  return {
    id: donation.id,
    donorName: donation.donorName,
    email: donation.email || "",
    phone: donation.phone || undefined,
    amount: Number(donation.amount),
    currency: donation.currency || "INR",
    purpose: donation.purpose || donation.campaign || undefined,
    paymentId: donation.paymentId || undefined,
    screenshotUrl: donation.screenshotUrl || undefined,
    status: validStatus,
    createdAt: donation.createdAt ? donation.createdAt.toISOString() : new Date().toISOString(),
  };
}

/* ---------- 1. POST /api/donation (Public) ---------- */
router.post(
  "/",
  uploadScreenshot,
  async (req: Request, res: Response): Promise<void> => {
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
        message?: string;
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
        message,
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

      const screenshotUrl = req.file
        ? `/uploads/payment-screenshots/${req.file.filename}`
        : null;
      const created = await prisma.donation.create({
        data: {
          donorName: finalName,
          email: email ? email.trim() : null,
          phone: phone ? phone.trim() : null,
          amount: numAmount,
          currency: currency || "INR",
          purpose: purpose || campaign || null,
          campaign: campaign || purpose || null,
          paymentId: paymentId || null,
          message: message ? message.trim() : null,
          screenshotUrl,
          status: "pending",
        },
      });

      res.status(201).json({ success: true, donation: formatDonation(created) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to record donation";
      console.error("Create donation error:", err);
      res.status(500).json({ error: msg });
    }
  }
);

/* ---------- 2. GET /api/donation/stats (Protected) ---------- */
router.get("/stats", requireAuth, async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const donations = await prisma.donation.findMany();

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
      const formatted = formatDonation(d);
      const isSuccess = formatted.status === "success";
      if (isSuccess) {
        totalAmount += formatted.amount;
      }

      if (formatted.status in statusBreakdown) {
        statusBreakdown[formatted.status]++;
      }

      const dDate = d.createdAt ? new Date(d.createdAt) : new Date();
      const dYearMonth = `${dDate.getFullYear()}-${String(dDate.getMonth() + 1).padStart(
        2,
        "0"
      )}`;

      if (dYearMonth === currentYearMonth) {
        thisMonthCount++;
        if (isSuccess) {
          thisMonthAmount += formatted.amount;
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
    console.error("Donation stats error:", err);
    res.status(500).json({ error: "Failed to fetch donation statistics" });
  }
});

/* ---------- 3. GET /api/donation (Protected: List all) ---------- */
router.get("/", requireAuth, async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const donations = await prisma.donation.findMany({
      orderBy: { createdAt: "desc" },
    });

    const formatted = donations.map(formatDonation);
    res.json(formatted);
  } catch (err) {
    console.error("Fetch donations error:", err);
    res.status(500).json({ error: "Failed to fetch donations" });
  }
});

/* ---------- 4. PATCH /api/donation/:id & /api/donation/:id/status (Protected: Update status) ---------- */
const handleUpdateStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid donation ID" });
      return;
    }

    const { status } = req.body as { status?: string };
    const rawStatus = (status || "").toLowerCase();

    const allowed = ["pending", "success", "failed", "verified", "rejected"];
    if (!rawStatus || !allowed.includes(rawStatus)) {
      res.status(400).json({ error: "Valid status is required" });
      return;
    }

    const target = await prisma.donation.findUnique({
      where: { id },
    });

    if (!target) {
      res.status(404).json({ error: "Donation record not found" });
      return;
    }

    const dbStatus = rawStatus === "verified" ? "success" : rawStatus === "rejected" ? "failed" : rawStatus;

    const updated = await prisma.donation.update({
      where: { id },
      data: { status: dbStatus },
    });

    res.json({ success: true, donation: formatDonation(updated) });
  } catch (err) {
    console.error("Update donation status error:", err);
    res.status(500).json({ error: "Failed to update donation status" });
  }
};

router.patch("/:id", requireAuth, handleUpdateStatus);
router.patch("/:id/status", requireAuth, handleUpdateStatus);

/* ---------- 5. DELETE /api/donation/:id (Protected) ---------- */
router.delete("/:id", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid donation ID" });
      return;
    }

    const target = await prisma.donation.findUnique({
      where: { id },
    });

    if (!target) {
      res.status(404).json({ error: "Donation record not found" });
      return;
    }

    await prisma.donation.delete({
      where: { id },
    });

    res.json({ success: true, message: "Donation record deleted successfully" });
  } catch (err) {
    console.error("Delete donation error:", err);
    res.status(500).json({ error: "Failed to delete donation record" });
  }
});

export default router;
