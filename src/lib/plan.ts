// The prices on the pricing page, worked out for one business.
export interface Answers { staff: number; locations: number; problems: string[]; hasWebsite: boolean }

export const each = (price: number, staff: number) => {
  const n = price / staff;
  return `£${Number.isInteger(n) ? n : n.toFixed(2)}`;
};

export function planFor({ staff, locations, problems, hasWebsite }: Answers) {
  const shop = staff > 1 || locations > 1;
  const price = shop ? 29 : 9;
  const extras: { name: string; why: string; monthly: number; upfront: number }[] = [];
  if (problems.includes("noshows") || problems.includes("phone"))
    extras.push({ name: "WhatsApp", why: "Clients book, confirm and get reminders by message, so the phone rings less.", monthly: 10, upfront: 0 });
  if (!hasWebsite)
    extras.push({ name: "Website", why: "You told us you don't have one. Booking is built in.", monthly: 10, upfront: 150 });
  return {
    name: shop ? "Shop" : "Solo",
    price,
    extras,
    monthly: price + extras.reduce((sum, x) => sum + x.monthly, 0),
    upfront: extras.reduce((sum, x) => sum + x.upfront, 0),
  };
}
