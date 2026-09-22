import "dotenv/config";
import bcrypt from "bcryptjs";
import { query } from "./src/lib/db.js";  // path check karo — agar ./lib/db.js hai to wahi

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME || "Admin";

if (!email || !password) {
  console.error("❌ ADMIN_EMAIL / ADMIN_PASSWORD missing in .env");
  process.exit(1);
}

const hash = await bcrypt.hash(password, 10);

const existing = await query<{ id: number }>(
  "SELECT id FROM admins WHERE email=$1",
  [email]
);

if (existing.length) {
  await query(
    "UPDATE admins SET password_hash=$1, name=$2 WHERE email=$3",
    [hash, name, email]
  );
  console.log(`✅ Admin updated: ${email} / ${password}`);
} else {
  await query(
    "INSERT INTO admins (email, password_hash, name) VALUES ($1,$2,$3)",
    [email, hash, name]
  );
  console.log(`✅ Admin created: ${email} / ${password}`);
}

process.exit(0);