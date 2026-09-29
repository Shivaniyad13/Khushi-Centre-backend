import { Router, type Request, type Response } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import type { GalleryData, GalleryImage } from "../types/gallery.js";

const router = Router();

// File paths
const dataDir = path.join(process.cwd(), "data");
const jsonFilePath = path.join(dataDir, "gallery.json");
const uploadDir = path.join(process.cwd(), "public", "uploads", "gallery");
const uploadDirAlt = path.join(process.cwd(), "uploads", "gallery");

// Ensure directories exist
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
if (!fs.existsSync(uploadDirAlt)) {
  fs.mkdirSync(uploadDirAlt, { recursive: true });
}

// Ensure JSON file exists
function readGalleryData(): GalleryData {
  try {
    if (!fs.existsSync(jsonFilePath)) {
      const initial: GalleryData = { images: [] };
      fs.writeFileSync(jsonFilePath, JSON.stringify(initial, null, 2));
      return initial;
    }
    const raw = fs.readFileSync(jsonFilePath, "utf-8");
    return JSON.parse(raw) as GalleryData;
  } catch (err) {
    console.error("Error reading gallery.json:", err);
    return { images: [] };
  }
}

function writeGalleryData(data: GalleryData): void {
  fs.writeFileSync(jsonFilePath, JSON.stringify(data, null, 2), "utf-8");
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
router.get("/", (_req: Request, res: Response): void => {
  try {
    const data = readGalleryData();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch gallery images" });
  }
});

/* ---------- 2. POST /api/gallery/upload (Protected) ---------- */
router.post(
  "/upload",
  requireAuth,
  upload.single("file"),
  (req: AuthRequest, res: Response): void => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No image file uploaded" });
        return;
      }

      // Also copy to uploadDirAlt for dual serving fallback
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

      const newImage: GalleryImage = {
        id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
        url: imageUrl,
        caption: caption || undefined,
      };

      const data = readGalleryData();
      data.images.unshift(newImage); // latest first
      writeGalleryData(data);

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
  (req: AuthRequest, res: Response): void => {
    try {
      const imageId = req.params.id;
      if (!imageId) {
        res.status(400).json({ error: "Image ID required" });
        return;
      }

      const data = readGalleryData();
      const targetIndex = data.images.findIndex((img) => img.id === imageId);

      if (targetIndex === -1) {
        res.status(404).json({ error: "Image not found" });
        return;
      }

      const [targetImage] = data.images.splice(targetIndex, 1);

      // Attempt to delete physical file
      if (targetImage && targetImage.url) {
        const filename = path.basename(targetImage.url);
        const filePrimary = path.join(uploadDir, filename);
        const fileAlt = path.join(uploadDirAlt, filename);

        if (fs.existsSync(filePrimary)) {
          fs.unlinkSync(filePrimary);
        }
        if (fs.existsSync(fileAlt)) {
          fs.unlinkSync(fileAlt);
        }
      }

      writeGalleryData(data);
      res.json({ success: true, message: "Image deleted successfully" });
    } catch (err) {
      res.status(500).json({ error: "Failed to delete image" });
    }
  }
);

/* Extra endpoint for compatibility: DELETE /api/gallery/upload with body { id } */
router.delete(
  "/upload",
  requireAuth,
  (req: AuthRequest, res: Response): void => {
    try {
      const { id } = req.body as { id?: string };
      if (!id) {
        res.status(400).json({ error: "Image ID required" });
        return;
      }

      const data = readGalleryData();
      const targetIndex = data.images.findIndex((img) => img.id === id);

      if (targetIndex === -1) {
        res.status(404).json({ error: "Image not found" });
        return;
      }

      const [targetImage] = data.images.splice(targetIndex, 1);

      if (targetImage && targetImage.url) {
        const filename = path.basename(targetImage.url);
        const filePrimary = path.join(uploadDir, filename);
        const fileAlt = path.join(uploadDirAlt, filename);

        if (fs.existsSync(filePrimary)) fs.unlinkSync(filePrimary);
        if (fs.existsSync(fileAlt)) fs.unlinkSync(fileAlt);
      }

      writeGalleryData(data);
      res.json({ success: true, message: "Image deleted successfully" });
    } catch (err) {
      res.status(500).json({ error: "Failed to delete image" });
    }
  }
);

export default router;
