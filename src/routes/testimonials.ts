import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";

const router = Router();

/* ---------- POST /api/testimonials ---------- */
router.post("/", async (req, res) => {
  try {
    const { name, message } = req.body as { name?: string; message?: string };
    if (!name || !message) {
      return res.status(400).json({ error: "Missing fields" });
    }

    const created = await prisma.testimonial.create({
      data: {
        name: name.trim(),
        message: message.trim(),
        approved: false,
      },
    });

    res.json(created);
  } catch (err) {
    console.error("Create testimonial error:", err);
    res.status(500).json({ error: "Failed to create testimonial" });
  }
});

/* ---------- GET /api/testimonials ---------- */
router.get("/", async (_req, res) => {
  try {
    const testimonials = await prisma.testimonial.findMany({
      where: { approved: true },
      orderBy: { createdAt: "desc" },
    });

    res.json(testimonials);
  } catch (err) {
    console.error("Fetch testimonials error:", err);
    res.status(500).json({ error: "Failed to fetch testimonials" });
  }
});

/* ---------- PATCH /api/testimonials/:id/approve ---------- */
router.patch("/:id/approve", requireAuth, async (req, res) => {
  try {
   const id = String(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid testimonial ID" });
    }

    const updated = await prisma.testimonial.update({
      where: { id },
      data: { approved: true },
    });

    res.json(updated);
  } catch (err) {
    console.error("Approve testimonial error:", err);
    res.status(500).json({ error: "Failed to approve testimonial" });
  }
});

export default router;