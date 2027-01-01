import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker, { freeTimes, hash, ukNow } from "./worker.js";

const all = { 0: [["09:00", "10:00"]], 1: [["09:00", "10:00"]], 2: [["09:00", "10:00"]], 3: [["09:00", "10:00"]], 4: [["09:00", "10:00"]], 5: [["09:00", "10:00"]], 6: [["09:00", "10:00"]] };

async function setup(hours = all) {
  const db = new DatabaseSync(":memory:"); db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const add = db.prepare("insert into shops values (?, 'Shop', '447700900123', ?, ?, ?)");
  for (const s of ["a", "b"]) add.run(s, JSON.stringify([{ name: "Cut", mins: 30, price: 18 }]), JSON.stringify(hours), await hash("key-" + s));
  const prepare = (sql) => { let v = []; const st = db.prepare(sql); const o = { bind: (...x) => (v = x, o), first: async () => st.get(...v) ?? null, all: async () => ({ results: st.all(...v) }), run: async () => ({ meta: { changes: st.run(...v).changes } }) }; return o; };
  const env = { DB: { prepare }, LIMIT: { limit: async () => ({ success: true }) } };
  return async (path, body, key) => { const r = await worker.fetch(new Request("https://x/api/" + path, body ? { method: "POST", body: JSON.stringify(body), headers: { "x-key": key ?? "" } } : { headers: { "x-key": key ?? "" } }), env); return [r.status, await r.json()]; };
}

test("free times respect hours, length, bookings and now", () => {
  const at = (d) => d.times.map((t) => t.time), taken = [{ starts: "2026-12-28T09:15", ends: "2026-12-28T09:30" }];
  const [mon, tue] = freeTimes(all, 30, taken, "2026-12-28T08:00");
  assert.deepEqual(at(mon), ["09:30"]);
  assert.deepEqual(at(tue), ["09:00", "09:15", "09:30"]);
  assert.deepEqual(at(freeTimes(all, 30, [], "2026-12-28T09:15")[0]), ["09:30"]);
  assert.deepEqual(freeTimes({}, 30, [], "2026-12-28T09:15")[0].times, []);
});

test("UK clock in summer and winter", () => {
  assert.equal(ukNow(new Date("2026-07-01T12:00Z")), "2026-07-01T13:00");
  assert.equal(ukNow(new Date("2026-12-28T12:00Z")), "2026-12-28T12:00");
});

test("a time can be booked once, in one shop, and only by a real request", async () => {
  const call = await setup(), date = (await call("a/times?service=0"))[1][3].date, b = { service: 0, start: date + "T09:00", name: "Sam", phone: "07700 900 456" };
  assert.deepEqual((await Promise.all([call("a/book", b), call("a/book", b)])).map((r) => r[0]).sort(), [200, 409]);
  assert.equal((await call("a/book", { ...b, start: date + "T09:15" }))[0], 409);
  assert.equal((await call("b/book", b))[0], 200);
  assert.equal((await call("a/book", { ...b, start: date + "T03:00" }))[0], 409);
  assert.equal((await call("a/book", { ...b, start: date + "T09:30", phone: "12" }))[0], 400);
  assert.equal((await call("a/book", { ...b, service: 9 }))[0], 400);
});

test("only the owner sees and changes the diary, and only their own", async () => {
  const call = await setup(), date = (await call("a/times?service=0"))[1][3].date;
  await call("a/book", { service: 0, start: date + "T09:00", name: "Sam", phone: "07700900456" });
  for (const k of ["", "key-b"]) { assert.equal((await call("a/diary", null, k))[0], 403); assert.equal((await call("a/remove", { id: 1 }, k))[0], 403); }
  await call("b/remove", { id: 1 }, "key-b");
  assert.equal((await call("a/diary", null, "key-a"))[1].bookings.length, 1);
  await call("a/close", { date }, "key-a"); await call("a/close", { date }, "key-a");
  assert.equal((await call("a/diary", null, "key-a"))[1].bookings.length, 2);
  assert.deepEqual((await call("a/times?service=0"))[1][3].times, []);
  await call("a/remove", { id: 1 }, "key-a");
  assert.equal((await call("a/diary", null, "key-a"))[1].bookings.length, 1);
});

test("a mobile barber has a place for each part of the day, and the booking keeps it", async () => {
  const mobile = { 1: [["09:00", "09:30", "Leith"], ["11:00", "11:30", "Portobello"]] };
  assert.deepEqual(freeTimes(mobile, 30, [], "2026-12-28T08:00")[0].times, [{ time: "09:00", place: "Leith" }, { time: "11:00", place: "Portobello" }]);
  const call = await setup(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, mobile[1]]))), date = (await call("a/times?service=0"))[1][3].date;
  assert.equal((await call("a/book", { service: 0, start: date + "T11:00", name: "Sam", phone: "07700900456" }))[1].place, "Portobello");
  assert.equal((await call("a/diary", null, "key-a"))[1].bookings[0].place, "Portobello");
});

test("signup keeps good details and refuses bad ones; the example page saves nothing", async () => {
  const db = new DatabaseSync(":memory:"); db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  db.prepare("insert into shops values ('example', 'E', '447700900123', ?, ?, 'x')").run(JSON.stringify([{ name: "Cut", mins: 30, price: 18 }]), JSON.stringify(all));
  const prepare = (sql) => { let v = []; const st = db.prepare(sql), o = { bind: (...x) => (v = x, o), first: async () => st.get(...v) ?? null, all: async () => ({ results: st.all(...v) }), run: async () => ({ meta: { changes: st.run(...v).changes } }) }; return o; };
  const sent = [], env = { DB: { prepare }, LIMIT: { limit: async () => ({ success: true }) }, LEADS: { send: async (m) => { sent.push(m.subject); if (sent.length > 1) throw new Error("mail down"); } } };
  const post = async (path, body) => (await worker.fetch(new Request("https://x/api/" + path, { method: "POST", body: JSON.stringify(body) }), env)).status;
  assert.equal(await post("signup", { business: "Cuts", contact: "07700 900123" }), 200);
  assert.equal(await post("signup", { business: "Cuts", contact: "a@b.co", plan: "A shop with a team" }), 200);
  assert.equal(await post("signup", { business: "Cuts", contact: "hello" }), 400);
  assert.equal(await post("signup", { business: "", contact: "a@b.co" }), 400);
  assert.equal(await post("signup", { business: "Bot", contact: "a@b.co", extra: "x" }), 200);
  assert.deepEqual(db.prepare("select plan from signups").all().map((r) => r.plan), ["solo", "shop"]);
  assert.deepEqual(sent, ["apptmint sign-up: Cuts", "apptmint sign-up: Cuts"]);
  assert.equal((await worker.fetch(new Request("https://x/pricing/"), env)).headers.get("location"), "https://x/");
  const day = ukNow(new Date(Date.now() + 2 * 864e5)).slice(0, 10);
  assert.equal(await post("example/book", { service: 0, start: day + "T09:00", name: "A", phone: "07700900123" }), 200);
  assert.equal(db.prepare("select count(*) n from bookings").get().n, 0);
});
