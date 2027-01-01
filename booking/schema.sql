-- One-person booking page (28 Dec 2026). Times are the shop's own clock (UK), as text: 2026-12-28T09:15
create table if not exists shops (
  slug     text primary key,        -- the end of the booking link: /book/<slug>
  name     text not null,
  whatsapp text not null,           -- digits with country code, 447...
  services text not null,           -- JSON [{"name","mins","price"}], price in pounds
  hours    text not null,           -- JSON {"1":[["09:00","12:30"],["13:00","17:00"]]}, 0 = Sunday; a mobile barber adds the place: ["09:00","12:30","Leith"]
  key_hash text not null            -- SHA-256 of the key in the owner's private diary link
);
create table if not exists bookings (
  id         integer primary key autoincrement,
  shop       text not null references shops(slug),
  starts     text not null,
  ends       text not null,
  service    text,                  -- null = the owner closed this day
  price      real,
  name       text,
  phone      text,
  place      text,                  -- where, for somebody who works in more than one place
  created_at text not null default (datetime('now'))
);
create index if not exists bookings_shop on bookings (shop, starts);
-- People who ask for a booking page on the front page (1 Jan 2027).
create table if not exists signups (
  id         integer primary key autoincrement,
  business   text not null,
  contact    text not null,
  plan       text not null,          -- solo or shop
  created_at text not null default (datetime('now'))
);
