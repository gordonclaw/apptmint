// node add-shop.mjs shops/<name>.json [--local]  Adds or updates a shop and prints its two links. A new shop gets a diary key, shown once.
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { hash } from "./worker.js";

const s = JSON.parse(readFileSync(process.argv[2], "utf8")), where = process.argv.includes("--local") ? "--local" : "--remote";
if (!/^[a-z0-9-]{2,40}$/.test(s.slug)) throw new Error("slug: small letters, numbers and - only");
if (!/^\d{10,15}$/.test(s.whatsapp)) throw new Error("whatsapp: digits only, with the country code");
if (!s.name || !s.services.length || s.services.some((x) => !x.name || !(x.mins > 0) || !(x.price >= 0))) throw new Error("name and services (name, mins, price) are needed");
if (Object.values(s.hours).flat().some(([a, b]) => ![a, b].every((t) => /^\d{2}:\d{2}$/.test(t)) || a >= b)) throw new Error("hours must look like 09:00");
const key = randomBytes(18).toString("base64url"), q = (v) => "'" + String(v).replaceAll("'", "''") + "'";
const values = [s.slug, s.name, s.whatsapp, JSON.stringify(s.services), JSON.stringify(s.hours), await hash(key)].map(q);
writeFileSync("add-shop.sql", `insert into shops (slug, name, whatsapp, services, hours, key_hash) values (${values}) on conflict (slug) do update set name = excluded.name, whatsapp = excluded.whatsapp, services = excluded.services, hours = excluded.hours;
select key_hash = ${values[5]} as fresh from shops where slug = ${values[0]};`);
try {
  const out = execSync(`npx wrangler d1 execute apptmint-booking ${where} --yes --json --file add-shop.sql`, { encoding: "utf8" });
  console.log("Booking page: /book/" + s.slug);
  // A remote file run returns no rows, so ask for the row on its own.
  const row = where === "--local" ? out : execSync(`npx wrangler d1 execute apptmint-booking --remote --json --command "select key_hash = ${values[5]} as fresh from shops where slug = ${values[0]}"`, { encoding: "utf8" });
  console.log(/"fresh":\s*1/.test(row) ? `Owner's diary: /diary/${s.slug}#${key}` : "Updated. The owner's diary link has not changed.");
} finally { rmSync("add-shop.sql"); }
