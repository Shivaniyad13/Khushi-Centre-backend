import fs from "fs";
import path from "path";
import { pool } from "../lib/db.js";

const sql = fs.readFileSync(path.join(process.cwd(), "src/db/schema.sql"), "utf-8");
await pool.query(sql);
console.log("✅ Tables created");
process.exit(0);