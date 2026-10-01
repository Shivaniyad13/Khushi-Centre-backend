import { Router, type Request, type Response } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";

const router = Router();

// Directory setup
const uploadDir = path.join(process.cwd(), "public", "uploads", "gallery");
const uploadDirAlt = path.join(process.cwd(), "uploads", "gallery");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
if (!fs.existsSync(uploadDirAlt)) {
  fs.mkdirSync(uploadDirAlt, { recursive: true });
}

/* ---------- Multer Setup ---------- */
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const unique = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error("Only PNG, JPG, JPEG, WEBP, GIF files are allowed"));
      return;
    }
    cb(null, true);
  },
});

/* ---------- 1. GET /api/gallery (Public) ---------- */
router.get("/", async (_req: Request, res: Response): Promise<void> => {
  try {
    const images = await prisma.gallery.findMany({
      orderBy: { createdAt: "desc" },
    });

    const formatted = images.map((img) => ({
      id: img.id,
      url: img.url,
      caption: img.caption || undefined,
    }));

    res.json({ images: formatted });
  } catch (err) {
    console.error("Gallery fetch error:", err);
    res.status(500).json({ error: "Failed to fetch gallery images" });
  }
});

/* ---------- 2. POST /api/gallery/upload (Protected) ---------- */
router.post(
  "/upload",
  requireAuth,
  upload.single("file"),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No image file uploaded" });
        return;
      }

      // Copy to uploadDirAlt for dual serving fallback
      const altFilePath = path.join(uploadDirAlt, req.file.filename);
      try {
        fs.copyFileSync(req.file.path, altFilePath);
      } catch (copyErr) {
        console.error("Failed to copy file to alt upload dir:", copyErr);
      }

      const caption = req.body.caption ? String(req.body.caption).trim() : undefined;
      const host = req.get("host") || "localhost:5000";
      const protocol = req.protocol || "http";
      const baseUrl = process.env.API_URL || `${protocol}://${host}`;
      const imageUrl = `${baseUrl}/uploads/gallery/${req.file.filename}`;

      const created = await prisma.gallery.create({
        data: {
          url: imageUrl,
          caption: caption || null,
        },
      });

      const newImage = {
        id: created.id,
        url: created.url,
        caption: created.caption || undefined,
      };

      res.status(201).json({ success: true, image: newImage });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      res.status(500).json({ error: msg });
    }
  }
);

/* ---------- 3. DELETE /api/gallery/:id (Protected) ---------- */
router.delete(
  "/:id",
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const imageId = String(req.params.id);
      if (!imageId) {
        res.status(400).json({ error: "Image ID required" });
        return;
      }

      const target = await prisma.gallery.findUnique({
        where: { id: imageId },
      });

      if (!target) {
        res.status(404).json({ error: "Image not found" });
        return;
      }

      await prisma.gallery.delete({
        where: { id: imageId },
      });

      // Attempt to delete physical file
      if (target.url) {
        const filename = path.basename(target.url);
        const filePrimary = path.join(uploadDir, filename);
        const fileAlt = path.join(uploadDirAlt, filename);

        if (fs.existsSync(filePrimary)) {
          try { fs.unlinkSync(filePrimary); } catch {}
        }
        if (fs.existsSync(fileAlt)) {
          try { fs.unlinkSync(fileAlt); } catch {}
        }
      }

      res.json({ success: true, message: "Image deleted successfully" });
    } catch (err) {
      console.error("Gallery delete error:", err);
      res.status(500).json({ error: "Failed to delete image" });
    }
  }
);

/* Extra endpoint for compatibility: DELETE /api/gallery/upload with body { id } */
router.delete(
  "/upload",
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.body as { id?: string };
      if (!id) {
        res.status(400).json({ error: "Image ID required" });
        return;
      }

      const target = await prisma.gallery.findUnique({
        where: { id },
      });

      if (!target) {
        res.status(404).json({ error: "Image not found" });
        return;
      }

      await prisma.gallery.delete({
        where: { id },
      });

      if (target.url) {
        const filename = path.basename(target.url);
        const filePrimary = path.join(uploadDir, filename);
        const fileAlt = path.join(uploadDirAlt, filename);

        if (fs.existsSync(filePrimary)) {
          try { fs.unlinkSync(filePrimary); } catch {}
        }
        if (fs.existsSync(fileAlt)) {
          try { fs.unlinkSync(fileAlt); } catch {}
        }
      }

      res.json({ success: true, message: "Image deleted successfully" });
    } catch (err) {
      console.error("Gallery delete error:", err);
      res.status(500).json({ error: "Failed to delete image" });
    }
  }
);

export default router;
