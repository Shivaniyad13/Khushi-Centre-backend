import { Router, type Request, type Response } from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import type { ContactMessage } from "../types/contact.js";

const router = Router();

const dataDir = path.join(process.cwd(), "data");
const jsonFilePath = path.join(dataDir, "contact.json");

interface ContactData {
  messages: ContactMessage[];
}

function readContactData(): ContactData {
  try {
    if (!fs.existsSync(jsonFilePath)) {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const initial: ContactData = { messages: [] };
      fs.writeFileSync(jsonFilePath, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const raw = fs.readFileSync(jsonFilePath, "utf-8");
    return JSON.parse(raw) as ContactData;
  } catch (err) {
    console.error("Error reading contact.json:", err);
    return { messages: [] };
  }
}

function writeContactData(data: ContactData): void {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(jsonFilePath, JSON.stringify(data, null, 2), "utf-8");
}

/* ---------- 1. POST /api/contact (Public contact submit) ---------- */
router.post("/", (req: Request, res: Response): void => {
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

    const newMessage: ContactMessage = {
      id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
      name: name.trim(),
      email: email.trim(),
      phone: phone ? phone.trim() : undefined,
      subject: subject ? subject.trim() : undefined,
      message: message.trim(),
      createdAt: new Date().toISOString(),
      read: false,
    };

    const data = readContactData();
    data.messages.unshift(newMessage); // latest first
    writeContactData(data);

    res.status(201).json({ success: true, message: newMessage });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to submit message";
    res.status(500).json({ error: msg });
  }
});

/* ---------- 2. GET /api/contact (Protected: List all, latest first) ---------- */
router.get("/", requireAuth, (_req: AuthRequest, res: Response): void => {
  try {
    const data = readContactData();
    res.json(data.messages);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch contact messages" });
  }
});

/* ---------- 3. PATCH /api/contact/:id/read (Protected: Toggle read status) ---------- */
router.patch("/:id/read", requireAuth, (req: AuthRequest, res: Response): void => {
  try {
    const { id } = req.params;
    const data = readContactData();
    const target = data.messages.find((m) => m.id === id);

    if (!target) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    // If explicit read property passed, use it; otherwise toggle
    if (typeof req.body?.read === "boolean") {
      target.read = req.body.read;
    } else {
      target.read = !target.read;
    }

    writeContactData(data);
    res.json({ success: true, message: target });
  } catch (err) {
    res.status(500).json({ error: "Failed to update read status" });
  }
});

/* ---------- Generic PATCH /api/contact/:id (Protected) ---------- */
router.patch("/:id", requireAuth, (req: AuthRequest, res: Response): void => {
  try {
    const { id } = req.params;
    const data = readContactData();
    const target = data.messages.find((m) => m.id === id);

    if (!target) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    if (typeof req.body?.read === "boolean") {
      target.read = req.body.read;
    } else if (req.body?.status) {
      target.read = req.body.status === "read" || req.body.status === "replied";
    } else {
      target.read = !target.read;
    }

    writeContactData(data);
    res.json({ success: true, message: target });
  } catch (err) {
    res.status(500).json({ error: "Failed to update message" });
  }
});

/* ---------- 4. DELETE /api/contact/:id (Protected) ---------- */
router.delete("/:id", requireAuth, (req: AuthRequest, res: Response): void => {
  try {
    const { id } = req.params;
    const data = readContactData();
    const index = data.messages.findIndex((m) => m.id === id);

    if (index === -1) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    data.messages.splice(index, 1);
    writeContactData(data);

    res.json({ success: true, message: "Contact message deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete contact message" });
  }
});

export default router;