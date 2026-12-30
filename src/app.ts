import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import "dotenv/config";
import path from "path";

import adminRoutes from "./routes/admin.js";
import testimonialRoutes from "./routes/testimonials.js";
import contactRoutes from "./routes/contact.js";
import galleryRoutes from "./routes/gallery.js";
import partnerRoutes from "./routes/partners.js";
import articleRoutes from "./routes/articles.js";

const app: Express = express();

app.use(cors({ origin: process.env.CLIENT_URL || "*" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/* ---------- Static Uploads ---------- */
app.use("/uploads", express.static(path.join(process.cwd(), "public", "uploads")));
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

app.get("/", (_req, res) =>
  res.json({ ok: true, service: "Khushi Centre Backend" })
);
app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/api/admin", adminRoutes);
app.use("/api/testimonials", testimonialRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/gallery", galleryRoutes);
app.use("/api/partners", partnerRoutes);
app.use("/api/articles", articleRoutes);

/* ---------- 404 Handler (API ke liye JSON return karega) ---------- */
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

/* ---------- Global Error Handler ---------- */
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Unhandled error:", err);
  
  // Multer file size / upload errors handle karne ke liye
  if (err.code === "LIMIT_FILE_SIZE") {
    res.status(400).json({ success: false, error: "File size too large" });
    return;
  }

  res.status(err.status || 500).json({
    success: false,
    error: err.message || "Internal Server Error",
  });
});

export default app;

