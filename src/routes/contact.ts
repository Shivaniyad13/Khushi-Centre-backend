import { Router, type Request, type Response } from "express";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";

const router = Router();

/* Helper function to format Prisma Contact to frontend expected shape */
function formatContact(contact: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  read: boolean;
  status: string | null;
  createdAt: Date | null;
}) {
  return {
    id: contact.id,
    name: contact.name,
    email: contact.email,
    phone: contact.phone || undefined,
    subject: contact.subject || undefined,
    message: contact.message,
    createdAt: contact.createdAt ? contact.createdAt.toISOString() : new Date().toISOString(),
    read: contact.read,
  };
}

/* ---------- 1. POST /api/contact (Public contact submit) ---------- */
router.post("/", async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, phone, subject, message } = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      subject?: string;
      message?: string;
    };

    if (!name || !email || !message) {
      res.status(400).json({ error: "Name, email, and message are required" });
      return;
    }

    const created = await prisma.contact.create({
      data: {
        name: name.trim(),
        email: email.trim(),
        phone: phone ? phone.trim() : null,
        subject: subject ? subject.trim() : null,
        message: message.trim(),
        read: false,
        status: "new",
      },
    });

    res.status(201).json({ success: true, message: formatContact(created) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to submit message";
    console.error("Contact submit error:", err);
    res.status(500).json({ error: msg });
  }
});

/* ---------- 2. GET /api/contact (Protected: List all, latest first) ---------- */
router.get("/", requireAuth, async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const messages = await prisma.contact.findMany({
      orderBy: { createdAt: "desc" },
    });

    const formatted = messages.map(formatContact);
    res.json(formatted);
  } catch (err) {
    console.error("Fetch contacts error:", err);
    res.status(500).json({ error: "Failed to fetch contact messages" });
  }
});

/* ---------- 3. PATCH /api/contact/:id/read (Protected: Toggle read status) ---------- */
router.patch("/:id/read", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid contact ID" });
      return;
    }

    const target = await prisma.contact.findUnique({
      where: { id },
    });

    if (!target) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    let newRead: boolean;
    if (typeof req.body?.read === "boolean") {
      newRead = req.body.read;
    } else {
      newRead = !target.read;
    }

    const updated = await prisma.contact.update({
      where: { id },
      data: {
        read: newRead,
        status: newRead ? "read" : "new",
      },
    });

    res.json({ success: true, message: formatContact(updated) });
  } catch (err) {
    console.error("Update read error:", err);
    res.status(500).json({ error: "Failed to update read status" });
  }
});

/* ---------- Generic PATCH /api/contact/:id (Protected) ---------- */
router.patch("/:id", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid contact ID" });
      return;
    }

    const target = await prisma.contact.findUnique({
      where: { id },
    });

    if (!target) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    let newRead: boolean;
    if (typeof req.body?.read === "boolean") {
      newRead = req.body.read;
    } else if (req.body?.status) {
      newRead = req.body.status === "read" || req.body.status === "replied";
    } else {
      newRead = !target.read;
    }

    const updated = await prisma.contact.update({
      where: { id },
      data: {
        read: newRead,
        status: newRead ? "read" : "new",
      },
    });

    res.json({ success: true, message: formatContact(updated) });
  } catch (err) {
    console.error("Update contact error:", err);
    res.status(500).json({ error: "Failed to update message" });
  }
});

/* ---------- 4. DELETE /api/contact/:id (Protected) ---------- */
router.delete("/:id", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid contact ID" });
      return;
    }

    const target = await prisma.contact.findUnique({
      where: { id },
    });

    if (!target) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    await prisma.contact.delete({
      where: { id },
    });

    res.json({ success: true, message: "Contact message deleted successfully" });
  } catch (err) {
    console.error("Delete contact error:", err);
    res.status(500).json({ error: "Failed to delete contact message" });
  }
});

export default router;