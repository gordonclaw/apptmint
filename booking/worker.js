// apptmint booking for one person: /book/<slug> for customers, /diary/<slug>#<key> for the owner.
const DAYS = 28, STEP = 15; // how far ahead people can book, and how far apart the start times are
const reply = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const at = (date, m) => `${date}T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const addDays = (date, n) => new Date(Date.parse(date + "T12:00Z") + n * 864e5).toISOString().slice(0, 10);
export const ukNow = (d = new Date()) => d.toLocaleString("sv-SE", { timeZone: "Europe/London" }).slice(0, 16).replace(" ", "T");
export const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Every start time that is inside opening hours, still to come, and clear of what is already booked. */
export function freeTimes(hours, length, taken, now) {
  return Array.from({ length: DAYS }, (_, i) => addDays(now.slice(0, 10), i)).map((date) => {
    const times = [];
    for (const [open, close, place] of hours[new Date(date + "T12:00Z").getUTCDay()] ?? [])
      for (let m = mins(open); m + length <= mins(close); m += STEP) {
        const s = at(date, m), e = at(date, m + length);
        if (s > now && !taken.some((b) => b.starts < e && b.ends > s)) times.push({ time: s.slice(11), place });
      }
    return { date, times };
  });
}

const upcoming = async (env, slug, now) => (await env.DB.prepare("select * from bookings where shop = ? and ends > ? order by starts").bind(slug, now).all()).results;

async function book(env, shop, body, now) {
  const service = shop.services[body.service], name = String(body.name ?? "").trim().slice(0, 80), phone = String(body.phone ?? "").slice(0, 30).replace(/[^\d+]/g, "");
  if (!service) return reply({ error: "Choose what you would like" }, 400);
  if (!name) return reply({ error: "We need your name" }, 400);
  if (!/^\+?\d{10,15}$/.test(phone)) return reply({ error: "That phone number does not look right" }, 400);
  const [date, time] = String(body.start ?? "").split("T");
  const free = freeTimes(shop.hours, service.mins, await upcoming(env, shop.slug, now), now);
  const gone = () => reply({ error: "Sorry, that time has just gone. Please choose another." }, 409);
  const slot = free.find((d) => d.date === date)?.times.find((t) => t.time === time);
  if (!slot) return gone();
  if (shop.slug.startsWith("example")) return reply({ starts: `${date}T${time}`, service: service.name, price: service.price, place: slot.place, example: true }); // the public demo keeps nothing
  const starts = `${date}T${time}`, ends = at(date, mins(time) + service.mins);
  // The check is inside the insert, so two people pressing Book together cannot both get the time.
  const r = await env.DB.prepare(`insert into bookings (shop, starts, ends, service, price, name, phone, place)
    select ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 where not exists (select 1 from bookings where shop = ?1 and starts < ?3 and ends > ?2)`)
    .bind(shop.slug, starts, ends, service.name, service.price, name, phone, slot.place ?? null).run();
  return r.meta.changes ? reply({ starts, service: service.name, price: service.price, place: slot.place, whatsapp: shop.whatsapp }) : gone();
}

async function signup(req, env) {
  if (Number(req.headers.get("content-length") || 0) > 5000) return reply({ error: "Too large" }, 413);
  const { success } = await env.LIMIT.limit({ key: req.headers.get("cf-connecting-ip") ?? "none" });
  if (!success) return reply({ error: "Too many tries. Please wait a minute." }, 429);
  const b = await req.json().catch(() => null), business = String(b?.business ?? "").trim().slice(0, 80), contact = String(b?.contact ?? "").trim().slice(0, 120);
  if (b?.extra) return reply({ ok: true }); // a hidden box only a robot fills in
  if (!business) return reply({ error: "We need your business name" }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) && !/^\+?\d{10,15}$/.test(contact.replace(/[\s()-]/g, ""))) return reply({ error: "That mobile or email does not look right" }, 400);
  await env.DB.prepare("insert into signups (business, contact, plan) values (?, ?, ?)").bind(business, contact, b.plan === "A shop with a team" ? "shop" : "solo").run();
  const line = (s) => s.replace(/\s+/g, " ");
  try { // the sign-up is already saved, so a failed email must not show the customer an error
    await env.LEADS.send({ from: { email: "leads@notify.doticrosst.com", name: "apptmint website" }, to: "hello@doticrosst.com", subject: `apptmint sign-up: ${line(business)}`,
      text: `Business: ${line(business)}\nContact: ${line(contact)}\nPlan: ${b.plan === "A shop with a team" ? "Shop, tell them when it is ready" : "Solo"}` });
  } catch (e) { console.error("sign-up email failed", e?.code, e?.message); }
  return reply({ ok: true });
}

async function api(req, env, slug, action) {
  const row = await env.DB.prepare("select * from shops where slug = ?").bind(slug).first();
  if (!row) return reply({ error: "We cannot find that booking page" }, 404);
  const shop = { ...row, services: JSON.parse(row.services), hours: JSON.parse(row.hours) }, now = ukNow();
  if (req.method === "GET" && !action) return reply({ name: shop.name, services: shop.services });
  if (req.method === "GET" && action === "times") {
    const service = shop.services[new URL(req.url).searchParams.get("service")];
    return service ? reply(freeTimes(shop.hours, service.mins, await upcoming(env, slug, now), now)) : reply({ error: "Unknown service" }, 400);
  }
  let body = {};
  if (req.method === "POST") {
    if (Number(req.headers.get("content-length") || 0) > 5000) return reply({ error: "Too large" }, 413);
    try { body = await req.json(); } catch { /* handled by the next line */ }
    if (!body || typeof body !== "object") return reply({ error: "Bad request" }, 400);
  }
  if (req.method === "POST" && action === "book") {
    const { success } = await env.LIMIT.limit({ key: req.headers.get("cf-connecting-ip") ?? "none" });
    return success ? book(env, shop, body, now) : reply({ error: "Too many tries. Please wait a minute." }, 429);
  }

  // Everything below is the owner's.
  if ((await hash(req.headers.get("x-key") ?? "")) !== shop.key_hash) return reply({ error: "This diary link is not right" }, 403);
  if (req.method === "GET" && action === "diary") return reply({ name: shop.name, today: now.slice(0, 10), bookings: await upcoming(env, slug, now.slice(0, 10)) });
  if (req.method === "POST" && action === "remove") {
    await env.DB.prepare("delete from bookings where id = ? and shop = ?").bind(Number(body.id) || 0, slug).run();
    return reply({ ok: true });
  }
  if (req.method === "POST" && action === "close") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date) || body.date < now.slice(0, 10)) return reply({ error: "Choose a day from today on" }, 400);
    await env.DB.prepare(`insert into bookings (shop, starts, ends) select ?1, ?2, ?3
      where not exists (select 1 from bookings where shop = ?1 and starts = ?2 and service is null)`).bind(slug, body.date + "T00:00", body.date + "T24:00").run();
    return reply({ ok: true });
  }
  return reply({ error: "Not found" }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), [, first, slug = "", action] = url.pathname.split("/");
    if (url.hostname === "www.apptmint.co.uk" || url.hostname.endsWith(".workers.dev") || (url.hostname === "apptmint.co.uk" && url.protocol === "http:")) return Response.redirect("https://apptmint.co.uk" + url.pathname + url.search, 301);
    if (url.pathname === "/api/signup" && req.method === "POST") return signup(req, env);
    if (first === "api") return api(req, env, slug, action);
    if ((first === "book" || first === "diary") && slug) return env.ASSETS.fetch(new URL("/" + first, url));
    if (/^(features|pricing|solutions|get-started|setup|chairs|contact|roadmap|security|terms)$/.test(first)) return Response.redirect(url.origin + "/", 301); // pages on the old site
    return env.ASSETS.fetch(req);
  },
};
