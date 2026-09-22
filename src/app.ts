import express, { type Express } from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
dotenv.config();

import adminRoutes from "./routes/admin.js";
import donationRoutes from "./routes/donations.js";
import testimonialRoutes from "./routes/testimonials.js";
import contactRoutes from "./routes/contact.js";

const app: Express = express();

app.use(cors({ origin: process.env.CLIENT_URL || "*" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/* ---------- Static Uploads ---------- */
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/api/admin", adminRoutes);
app.use("/api/donations", donationRoutes);
app.use("/api/testimonials", testimonialRoutes);
app.use("/api/contact", contactRoutes);

export default app;