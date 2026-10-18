import { Router, type Request, type Response } from "express";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";

const router = Router();

/* ---------- Cloudinary Config ---------- */
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

/* ---------- Multer + Cloudinary Storage ---------- */
const storage = new CloudinaryStorage({
  cloudinary,
  params: async (_req: Request, file: Express.Multer.File) => {
    const ext = file.originalname.split(".").pop()?.toLowerCase() || "jpg";
    return {
      folder: "khushi-centre/gallery",
      resource_type: "image",
      format: ext === "jpeg" ? "jpg" : ext,
      public_id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    };
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error("Only PNG, JPG, JPEG, WEBP, GIF files are allowed"));
      return;
    }
    cb(null, true);
  },
});

/* ---------- Helper: extract public_id from Cloudinary URL ---------- */
function extractPublicId(url: string): string | null {
  if (!url || !url.includes("res.cloudinary.com")) return null;
  try {
    // URL: https://res.cloudinary.com/<cloud>/image/upload/v123/folder/name.ext
    const afterUpload = url.split("/upload/")[1];
    if (!afterUpload) return null;
    // Remove version segment (v123456/)
    const withoutVersion = afterUpload.replace(/^v\d+\//, "");
    // Remove extension
    const withoutExt = withoutVersion.replace(/\.[^/.]+$/, "");
    return withoutExt;
  } catch {
    return null;
  }
}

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

      // Cloudinary URL is in req.file.path (or secure_url from multer-storage-cloudinary)
      const cloudUrl =
        (req.file as unknown as { path?: string; secure_url?: string }).path ||
        (req.file as unknown as { secure_url?: string }).secure_url ||
        "";

      if (!cloudUrl) {
        res.status(500).json({ error: "Cloudinary upload failed — no URL returned" });
        return;
      }

      const caption = req.body.caption ? String(req.body.caption).trim() : undefined;

      const created = await prisma.gallery.create({
        data: {
          url: cloudUrl,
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
      console.error("Gallery upload error:", msg);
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

      const target = await prisma.gallery.findUnique({ where: { id: imageId } });
      if (!target) {
        res.status(404).json({ error: "Image not found" });
        return;
      }

      // Delete from Cloudinary
      if (target.url) {
        const publicId = extractPublicId(target.url);
        if (publicId) {
          try {
            await cloudinary.uploader.destroy(publicId);
          } catch (cloudErr) {
            console.error("Cloudinary delete failed:", cloudErr);
            // Continue anyway — DB delete should proceed
          }
        }
      }

      await prisma.gallery.delete({ where: { id: imageId } });

      res.json({ success: true, message: "Image deleted successfully" });
    } catch (err) {
      console.error("Gallery delete error:", err);
      res.status(500).json({ error: "Failed to delete image" });
    }
  }
);

/* ---------- Extra compat: DELETE /api/gallery/upload with body { id } ---------- */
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

      const target = await prisma.gallery.findUnique({ where: { id } });
      if (!target) {
        res.status(404).json({ error: "Image not found" });
        return;
      }

      if (target.url) {
        const publicId = extractPublicId(target.url);
        if (publicId) {
          try {
            await cloudinary.uploader.destroy(publicId);
          } catch (cloudErr) {
            console.error("Cloudinary delete failed:", cloudErr);
          }
        }
      }

      await prisma.gallery.delete({ where: { id } });

      res.json({ success: true, message: "Image deleted successfully" });
    } catch (err) {
      console.error("Gallery delete error:", err);
      res.status(500).json({ error: "Failed to delete image" });
    }
  }
);

export default router;