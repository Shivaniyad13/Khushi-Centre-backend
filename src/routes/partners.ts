import { Router, type Request, type Response } from "express";
import multer from "multer";
import path from "path";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import { prisma } from "../lib/prisma.js";
import { sendPartnerAlert } from "../lib/mailer.js";
import { cloudinary } from "../lib/cloudinary.js";

const router = Router();

const storage = new CloudinaryStorage({
  cloudinary,
  params: async (_req: Request, file: Express.Multer.File) => {
    const ext = file.originalname.split(".").pop()?.toLowerCase() || "jpg";
    return {
      folder: "khushi-centre/partners",
      resource_type: "image",
      format: ext === "jpeg" ? "jpg" : ext,
      public_id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    };
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"];
    const allowedExtensions = [".png", ".jpg", ".jpeg", ".webp", ".gif"];
    const extension = path.extname(file.originalname).toLowerCase();
    const validMime = allowedTypes.includes(file.mimetype.toLowerCase());
    const validExtension = allowedExtensions.includes(extension);

    if (validMime || (file.mimetype === "application/octet-stream" && validExtension)) {
      cb(null, true);
      return;
    }
    cb(new Error("Only PNG, JPG, JPEG, WEBP, or GIF images are allowed"));
  },
});

router.get("/", async (_req: Request, res: Response) => {
  try {
    const partners = await prisma.partner.findMany({
      where: { status: "approved" },
      orderBy: { createdAt: "desc" },
    });
    res.json(partners);
  } catch (err) {
    console.error("Fetch partners error:", err);
    res.status(500).json({ error: "Failed to fetch partners" });
  }
});

router.post("/", upload.single("logo"), async (req: Request, res: Response) => {
  try {
    const { name, website, description, email, phone } = req.body as {
      name?: string;
      website?: string;
      description?: string;
      email?: string;
      phone?: string;
    };

    if (!name || !name.trim()) {
      res.status(400).json({ error: "Partner name is required" });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "Logo is required" });
      return;
    }

    const logoUrl =
      (file as unknown as { path?: string; secure_url?: string }).path ||
      (file as unknown as { secure_url?: string }).secure_url ||
      "";
    if (!logoUrl) {
      res.status(500).json({ error: "Logo upload failed — no URL returned" });
      return;
    }

    const created = await prisma.partner.create({
      data: {
        name: name.trim(),
        website: website?.trim() || null,
        description: description?.trim() || null,
        email: email?.trim() || null,
        phone: phone?.trim() || null,
        logoUrl,
        status: "pending",
      },
    });

    sendPartnerAlert({
      name: created.name,
      email: created.email || undefined,
      phone: created.phone || undefined,
      website: created.website || undefined,
      description: created.description || undefined,
      logoUrl,
    }).catch((e) => console.error("Partner alert email failed:", e));

    res.status(201).json({ success: true, partner: created });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to submit";
    console.error("Partner submit error:", err);
    res.status(500).json({ error: msg });
  }
});

export default router;