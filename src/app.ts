import "dotenv/config";
import express, { type Express } from "express";
import cors from "cors";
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

export default app;