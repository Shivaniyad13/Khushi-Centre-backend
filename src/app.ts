import express, { type Express } from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
dotenv.config();

import adminRoutes from "./routes/admin.js";
import donationRoutes from "./routes/donation.js";
import testimonialRoutes from "./routes/testimonials.js";
import contactRoutes from "./routes/contact.js";
import galleryRoutes from "./routes/gallery.js";
import partnerRoutes from "./routes/partners.js";
import cashfreeRoutes from "./routes/cashfree.js";
import articleRoutes from "./routes/articles.js";

const app: Express = express();

app.use(cors({ origin: process.env.CLIENT_URL || "*" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/* ---------- Static Uploads ---------- */
app.use("/uploads", express.static(path.join(process.cwd(), "public", "uploads")));
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/api/admin", adminRoutes);
app.use("/api/donation", donationRoutes);
app.use("/api/donations", donationRoutes);
app.use("/api/testimonials", testimonialRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/gallery", galleryRoutes);
app.use("/api/partners", partnerRoutes);
app.use("/api/cashfree", cashfreeRoutes);
app.use("/api/articles", articleRoutes);

export default app;