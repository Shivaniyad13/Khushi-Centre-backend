import { Router, type Request, type Response } from "express";
import multer from "multer";
import path from "path";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import { sendArticleAlert } from "../lib/mailer.js";
import { cloudinary, extractCloudinaryPublicId } from "../lib/cloudinary.js";

const router = Router();

const storage = new CloudinaryStorage({
  cloudinary,
  params: async (_req: Request, file: Express.Multer.File) => {
    const ext = file.originalname.split(".").pop()?.toLowerCase() || "jpg";
    const isPdf = file.mimetype === "application/pdf" || ext === "pdf";
    const baseId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (isPdf) {
      return {
        folder: "khushi-centre/articles",
        resource_type: "raw",
        public_id: `${baseId}.pdf`,
      };
    }
    return {
      folder: "khushi-centre/articles",
      resource_type: "image",
      format: ext === "jpeg" ? "jpg" : ext,
      public_id: baseId,
    };
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "application/pdf"];
    const allowedExtensions = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf"];
    const extension = path.extname(file.originalname).toLowerCase();
    const validMime = allowedTypes.includes(file.mimetype.toLowerCase());
    const validExtension = allowedExtensions.includes(extension);

    if (validMime || (file.mimetype === "application/octet-stream" && validExtension)) {
      cb(null, true);
      return;
    }
    cb(new Error("Only PDF, PNG, JPG, JPEG, WEBP, or GIF files are allowed"));
  },
});

router.get("/", async (_req: Request, res: Response) => {
  try {
    const voterKey = String(_req.query.voterKey || "");
    const articles = await prisma.article.findMany({
      where: { status: "approved" },
      orderBy: { createdAt: "desc" },
      include: {
        likes: voterKey ? { where: { voterKey } } : false,
        _count: { select: { likes: true, comments: true } },
        comments: {
          orderBy: { createdAt: "asc" },
          select: { id: true, name: true, text: true, createdAt: true },
        },
      },
    });
    res.json(articles.map((article) => ({
      id: article.id,
      title: article.title,
      authorName: article.authorName,
      category: article.category,
      excerpt: article.excerpt,
      content: article.content,
      imageUrl: article.imageUrl,
      documentUrl: article.documentUrl,
      createdAt: article.createdAt,
      likes: article._count.likes,
      liked: voterKey ? article.likes.length > 0 : false,
      comments: article.comments.map((comment) => ({
        id: comment.id,
        name: comment.name,
        text: comment.text,
        date: comment.createdAt.toISOString(),
      })),
    })));
  } catch (err) {
    console.error("Fetch articles error:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to fetch articles",
    });
  }
});

router.post(
  "/",
  upload.fields([
    { name: "image", maxCount: 1 },
    { name: "document", maxCount: 1 },
  ]),
  async (req: Request, res: Response) => {
  try {
    const { title, authorName, authorEmail, phone, category, excerpt, content } =
      req.body as Record<string, string>;

    if (!title?.trim() || !authorName?.trim() || !authorEmail?.trim() ||
        !category?.trim() || !excerpt?.trim() || !content?.trim()) {
      res.status(400).json({ error: "Please complete all required article fields" });
      return;
    }

    const files = req.files as {
      image?: Express.Multer.File[];
      document?: Express.Multer.File[];
    } | undefined;
    const imageFile = files?.image?.[0];
    const documentFile = files?.document?.[0];

    const getFileUrl = (file?: Express.Multer.File): string | null => {
      if (!file) return null;
      return (
        (file as unknown as { path?: string; secure_url?: string }).path ||
        (file as unknown as { secure_url?: string }).secure_url ||
        null
      );
    };

    const created = await prisma.article.create({
      data: {
        title: title.trim(),
        authorName: authorName.trim(),
        authorEmail: authorEmail.trim(),
        phone: phone?.trim() || null,
        category: category.trim(),
        excerpt: excerpt.trim(),
        content: content.trim(),
        imageUrl: getFileUrl(imageFile),
        documentUrl: getFileUrl(documentFile),
        status: "pending",
      },
    });

    sendArticleAlert({
      title: created.title,
      authorName: created.authorName,
      authorEmail: created.authorEmail,
      category: created.category,
      excerpt: created.excerpt,
    }).catch((err) => console.error("Article alert email failed:", err));

    res.status(201).json({
      success: true,
      message: "Article submitted successfully. It will be visible after admin approval.",
      article: created,
    });
  } catch (err) {
    console.error("Create article error:", err);
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to submit article" });
  }
  }
);

router.post("/:id/like", async (req: Request, res: Response) => {
  try {
    const voterKey = String(req.body?.voterKey || "").trim();
    if (!voterKey) {
      res.status(400).json({ error: "Voter key is required" });
      return;
    }

    const articleId = String(req.params.id);
    const existing = await prisma.articleLike.findUnique({
      where: { articleId_voterKey: { articleId, voterKey } },
    });

    if (existing) {
      await prisma.articleLike.delete({
        where: { id: existing.id },
      });
    } else {
      await prisma.articleLike.create({
        data: { articleId, voterKey },
      });
    }

    const likes = await prisma.articleLike.count({ where: { articleId } });
    res.json({ liked: !existing, likes });
  } catch (err) {
    res.status(500).json({ error: "Failed to update article like" });
  }
});

router.post("/:id/comments", async (req: Request, res: Response) => {
  try {
    const name = String(req.body?.name || "").trim();
    const text = String(req.body?.text || "").trim();
    if (!text) {
      res.status(400).json({ error: "Comment text is required" });
      return;
    }

    const comment = await prisma.articleComment.create({
      data: {
        articleId: String(req.params.id),
        name: name || "Anonymous",
        text,
      },
    });

    res.status(201).json({
      id: comment.id,
      name: comment.name,
      text: comment.text,
      date: comment.createdAt.toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to add comment" });
  }
});

router.get("/admin", requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const status = (_req.query.status as string | undefined) || "all";
    const articles = await prisma.article.findMany({
      where: status === "all" ? {} : { status },
      orderBy: { createdAt: "desc" },
    });
    res.json(articles);
  } catch (err) {
    console.error("Fetch admin articles error:", err);
    res.status(500).json({ error: "Failed to fetch articles" });
  }
});

router.patch("/admin/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { status } = req.body as { status?: string };
    if (!status || !["pending", "approved", "rejected"].includes(status)) {
      res.status(400).json({ error: "Invalid article status" });
      return;
    }
    const article = await prisma.article.update({
      where: { id: String(req.params.id) },
      data: { status },
    });
    res.json({ success: true, article });
  } catch (err) {
    res.status(500).json({ error: "Failed to update article" });
  }
});

router.delete("/admin/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const article = await prisma.article.findUnique({ where: { id: String(req.params.id) } });
    if (!article) {
      res.status(404).json({ error: "Article not found" });
      return;
    }
    for (const url of [article.imageUrl, article.documentUrl]) {
      if (!url) continue;
      const asset = extractCloudinaryPublicId(url);
      if (asset) {
        try {
          await cloudinary.uploader.destroy(asset.publicId, {
            resource_type: asset.resourceType,
          });
        } catch (cloudErr) {
          console.error("Cloudinary delete failed:", cloudErr);
        }
      }
    }
    await prisma.article.delete({ where: { id: article.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete article" });
  }
});

export default router;
