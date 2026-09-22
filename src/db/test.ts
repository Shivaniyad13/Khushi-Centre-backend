import { query } from "../lib/db.js";

const rows = await query("SELECT NOW() as now");
console.log("✅ DB connected:", rows[0]);
process.exit(0);