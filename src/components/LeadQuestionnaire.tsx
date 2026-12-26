import { useEffect, useRef, useState } from "react";
import { each, planFor } from "../lib/plan";

interface FormData {
  business_type: string;
  locations: number;
  staff: number;
  years_in_business: string;
  has_website: string;
  website_url: string;
  instagram: string;
  facebook: string;
  google_maps: string;
  name: string;
  email: string;
  phone: string;
  business_name: string;
  books_by: string;
  problems: string[];
  wishes: string[];
  consent: boolean;
}

interface ScoreResult {
  total: number;
  digital_presence: number;
  business_size: number;
  seo_opportunity: number;
  recommendations: string[];
  effort_level: string;
  tier: string;
}

const STEPS = ["Your trade", "Your team", "Booking now", "What it costs you", "Extras", "Online", "Your details"];
const RESULTS = STEPS.length;

const TRADES = [
  ["barber", "Barbershop"],
  ["hairdresser", "Hair salon"],
  ["hair-beauty", "Hair and beauty"],
  ["beauty", "Nails, brows or beauty"],
  ["therapy", "Physio or therapy"],
  ["other", "Something else"],
];
const BOOKS_BY = ["They ring us", "WhatsApp or text", "Instagram or Facebook", "They walk in", "A paper diary", "Another booking system"];
const PROBLEMS = [
  ["noshows", "People who book and don't turn up"],
  ["phone", "The phone ringing mid-cut"],
  ["empty", "Empty chairs on quiet days"],
  ["return", "Clients who come once and vanish"],
  ["evenings", "Evenings spent on admin"],
  ["figures", "Not knowing what we really made"],
];
const WISHES = ["A loyalty card", "Consultation forms", "A cancellation list", "Prepaid bundles", "Deposits when they book", "Someone to ring for help"];

function calculateScore(data: FormData): ScoreResult {
  let digital_presence = 0;
  let business_size = 0;
  const recommendations: string[] = [];

  // Digital presence scoring (0-40)
  if (data.has_website === "yes" && data.website_url) {
    digital_presence += 10;
  } else {
    recommendations.push("You don't have a website. This is the single biggest thing you can do to get found online. We can build one for you.");
  }

  if (data.instagram && data.instagram.trim() !== "") {
    digital_presence += 8;
  } else {
    recommendations.push("No Instagram presence. For a visual business like yours, Instagram is where your clients discover you.");
  }

  if (data.facebook && data.facebook.trim() !== "") {
    digital_presence += 7;
  } else {
    recommendations.push("No Facebook page. Many local customers still search Facebook for nearby businesses.");
  }

  if (data.google_maps && data.google_maps.trim() !== "") {
    digital_presence += 15;
  } else {
    recommendations.push("No Google Maps listing found. This is critical. Most clients search 'barber near me' or 'hairdresser near me'. Without a Google Business Profile, you're invisible in local search.");
  }

  // Business size scoring (0-30)
  if (data.locations >= 3) {
    business_size += 15;
  } else if (data.locations === 2) {
    business_size += 10;
  } else {
    business_size += 5;
  }

  if (data.staff >= 10) {
    business_size += 15;
  } else if (data.staff >= 5) {
    business_size += 10;
  } else if (data.staff >= 2) {
    business_size += 7;
  } else {
    business_size += 3;
  }

  // Years in business bonus
  const yearsMap: Record<string, number> = {
    "less-than-1": 0,
    "1-3": 5,
    "3-5": 10,
    "5-10": 15,
    "10+": 20,
  };
  const years_bonus = yearsMap[data.years_in_business] || 0;

  // SEO opportunity is inverse of digital presence
  const seo_opportunity = 40 - digital_presence;

  const total = digital_presence + business_size + years_bonus;

  // Effort level
  let effort_level: string;
  let tier: string;
  if (digital_presence <= 10) {
    effort_level = "High";
    tier = "Full build recommended: website, Google Business Profile, social setup, and SEO.";
  } else if (digital_presence <= 25) {
    effort_level = "Medium";
    tier = "Good foundations but gaps to fill. SEO optimisation and missing channels will make a big difference.";
  } else {
    effort_level = "Low";
    tier = "Strong digital presence. Fine-tuning SEO and connecting your systems with Apptmint will maximise what you already have.";
  }

  if (recommendations.length === 0) {
    recommendations.push("Your digital presence looks solid. Apptmint can connect everything together and automate the admin.");
  }

  return { total, digital_presence, business_size, seo_opportunity, recommendations, effort_level, tier };
}

export default function LeadQuestionnaire() {
  const [step, setStep] = useState(0);
  const [saved, setSaved] = useState(true);
  const [loading, setLoading] = useState(false);
  const [score, setScore] = useState<ScoreResult | null>(null);
  const [data, setData] = useState<FormData>({
    business_type: "",
    locations: 1,
    staff: 1,
    years_in_business: "",
    has_website: "",
    website_url: "",
    instagram: "",
    facebook: "",
    google_maps: "",
    name: "",
    email: "",
    phone: "",
    business_name: "",
    books_by: "",
    problems: [],
    wishes: [],
    consent: false,
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [step]);

  const plan = planFor({ staff: data.staff, locations: data.locations, problems: data.problems, hasWebsite: data.has_website !== "no" });

  const update = (field: keyof FormData, value: string | number | boolean | string[]) => {
    setData((prev) => ({ ...prev, [field]: value }));
  };

  const toggle = (field: "problems" | "wishes", value: string, max = Infinity) => {
    const now = data[field];
    if (now.includes(value)) update(field, now.filter((v) => v !== value));
    else if (now.length < max) update(field, [...now, value]);
  };

  const canProceed = [
    data.business_type !== "" && data.years_in_business !== "",
    true,
    data.books_by !== "",
    data.problems.length > 0,
    true,
    data.has_website !== "",
    data.name.trim() !== "" && data.email.trim() !== "" && data.business_name.trim() !== "" && data.consent,
  ][step];

  const handleSubmit = async () => {
    setLoading(true);
    const result = calculateScore(data);
    let ok = false;
    const label = (value: string) => PROBLEMS.find(([v]) => v === value)?.[1];
    const notes = [
      `Books by: ${data.books_by}`,
      `Costs them most: ${data.problems.map(label).join("; ")}`,
      `Wants: ${data.wishes.join("; ") || "nothing extra"}`,
      `Shown: ${plan.name}, £${plan.monthly} a month${plan.upfront ? ` and £${plan.upfront} upfront` : ""}`,
    ].join("\n");
    setScore(result);

    try {
      const { createClient } = await import("@supabase/supabase-js");
      const url = (import.meta as any).env?.PUBLIC_SUPABASE_URL;
      const key = (import.meta as any).env?.PUBLIC_SUPABASE_ANON_KEY;

      if (url && key) {
        const supabase = createClient(url, key);
        const { error } = await supabase.from("leads").insert({
          business_type: data.business_type,
          business_name: data.business_name,
          locations: data.locations,
          staff: data.staff,
          years_in_business: data.years_in_business,
          has_website: data.has_website === "yes",
          website_url: data.website_url || null,
          instagram: data.instagram || null,
          facebook: data.facebook || null,
          google_maps: data.google_maps || null,
          name: data.name,
          email: data.email,
          phone: data.phone || null,
          score_total: result.total,
          score_digital: result.digital_presence,
          score_business: result.business_size,
          score_seo_opportunity: result.seo_opportunity,
          effort_level: result.effort_level,
          notes,
          gdpr_consent: data.consent,
        });
        ok = !error;
      } else {
        // Fallback to Netlify Forms
        const payload: Record<string, string> = {
          "form-name": "lead-questionnaire",
          business_type: data.business_type,
          business_name: data.business_name,
          locations: String(data.locations),
          staff: String(data.staff),
          years_in_business: data.years_in_business,
          has_website: data.has_website,
          website_url: data.website_url,
          instagram: data.instagram,
          facebook: data.facebook,
          google_maps: data.google_maps,
          name: data.name,
          email: data.email,
          phone: data.phone,
          score_total: String(result.total),
          score_digital: String(result.digital_presence),
          score_business: String(result.business_size),
          score_seo_opportunity: String(result.seo_opportunity),
          effort_level: result.effort_level,
          notes,
        };
        const response = await fetch("/", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(payload).toString(),
        });
        ok = response.ok;
      }
    } catch (err) {
      console.error("Form submission failed:", err);
    }

    setLoading(false);
    setSaved(ok);
    setStep(RESULTS);
  };

  const inputClass =
    "w-full rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 transition-all duration-200 placeholder:text-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20";

  const optionBtn = (selected: boolean) =>
    `flex-1 rounded-lg border-2 px-4 py-4 text-left text-base font-medium transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-40 ${
      selected
        ? "border-emerald-500 bg-emerald-50 text-emerald-700"
        : "border-gray-200 bg-white text-gray-700 hover:border-gray-400"
    }`;

  const title = (text: string, sub?: string) => (
    <div>
      <h2 ref={heading} tabIndex={-1} className="scroll-mt-40 text-3xl font-black text-gray-900 outline-none sm:text-4xl">{text}</h2>
      {sub && <p className="mt-2 text-base text-gray-600">{sub}</p>}
    </div>
  );

  const counter = (field: "staff" | "locations", label: string) => (
    <div className="flex items-center justify-between gap-4 rounded-lg border-2 border-gray-200 p-4">
      <span className="text-base font-semibold text-gray-900">{label}</span>
      <div className="flex items-center gap-2">
        {[-1, 1].map((by) => (
          <button
            key={by}
            type="button"
            aria-label={`${by < 0 ? "Fewer" : "More"}: ${label}`}
            disabled={by < 0 && data[field] === 1}
            onClick={() => update(field, Math.min(99, data[field] + by))}
            className={`${by > 0 ? "order-3" : ""} h-12 w-12 cursor-pointer rounded-lg bg-emerald-50 text-2xl font-bold text-emerald-700 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {by < 0 ? "\u2212" : "+"}
          </button>
        ))}
        <output className="order-2 w-12 text-center text-2xl font-black tabular-nums text-gray-900">{data[field]}</output>
      </div>
    </div>
  );

  return (
    <form
      className="mx-auto max-w-2xl"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canProceed || loading) return;
        if (step === RESULTS - 1) handleSubmit();
        else setStep(step + 1);
      }}
    >
      {step < RESULTS && (
        <div className="mb-10">
          <p className="text-sm font-semibold text-gray-600">{STEPS[step]}, {step + 1} of {RESULTS}</p>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {STEPS.map((label, i) => (
              <span key={label} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-emerald-500" : "bg-gray-200"}`} />
            ))}
          </div>
        </div>
      )}

      {step === 0 && (
        <div className="space-y-6">
          {title("What's on the sign outside?")}
          <div className="grid gap-3 sm:grid-cols-2">
            {TRADES.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={data.business_type === value} onClick={() => update("business_type", value)} className={optionBtn(data.business_type === value)}>{label}</button>
            ))}
          </div>
          <div>
            <p className="mb-3 block text-sm font-semibold text-gray-900">How long have you been in business?</p>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {[
                { value: "less-than-1", label: "< 1 year" },
                { value: "1-3", label: "1-3 years" },
                { value: "3-5", label: "3-5 years" },
                { value: "5-10", label: "5-10 years" },
                { value: "10+", label: "10+ years" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={data.years_in_business === opt.value}
                  onClick={() => update("years_in_business", opt.value)}
                  className={optionBtn(data.years_in_business === opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-6">
          {title("How many of you take bookings?", "Count yourself, and anyone renting a chair.")}
          {counter("staff", "People")}
          {counter("locations", "Shops")}
          <p className="rounded-lg bg-gray-50 p-5 text-base text-gray-700" aria-live="polite">
            <strong className="text-gray-900">{plan.name}, £{plan.price} a month.</strong>{" "}
            {data.staff > 1 ? `That is ${each(plan.price, data.staff)} each, and it stays £${plan.price} when you take someone on.` : plan.name === "Solo" ? "One person, unlimited bookings." : "Unlimited staff and bookings."}
          </p>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          {title("How do most people book with you today?")}
          <div className="grid gap-3 sm:grid-cols-2">
            {BOOKS_BY.map((label) => (
              <button key={label} type="button" aria-pressed={data.books_by === label} onClick={() => update("books_by", label)} className={optionBtn(data.books_by === label)}>{label}</button>
            ))}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-6">
          {title("What's costing you the most?", `Choose up to three. ${data.problems.length} chosen.`)}
          <div className="grid gap-3 sm:grid-cols-2">
            {PROBLEMS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={data.problems.includes(value)} disabled={data.problems.length === 3 && !data.problems.includes(value)} onClick={() => toggle("problems", value, 3)} className={optionBtn(data.problems.includes(value))}>{label}</button>
            ))}
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-6">
          {title("What would you add if you could?", "These are not in Apptmint yet. Your answers help decide what we build next.")}
          <div className="grid gap-3 sm:grid-cols-2">
            {WISHES.map((label) => (
              <button key={label} type="button" aria-pressed={data.wishes.includes(label)} onClick={() => toggle("wishes", label)} className={optionBtn(data.wishes.includes(label))}>{label}</button>
            ))}
          </div>
        </div>
      )}

      {/* Online presence */}
      {step === 5 && (
        <div className="space-y-6">
          {title("Where can people find you?")}
          <div>
            <p className="mb-3 block text-sm font-semibold text-gray-900">Do you have a website?</p>
            <div className="flex gap-3">
              <button type="button" aria-pressed={data.has_website === "yes"} onClick={() => update("has_website", "yes")} className={optionBtn(data.has_website === "yes")}>Yes</button>
              <button type="button" aria-pressed={data.has_website === "no"} onClick={() => update("has_website", "no")} className={optionBtn(data.has_website === "no")}>No</button>
            </div>
          </div>

          {data.has_website === "yes" && (
            <div>
              <label htmlFor="website_url" className="mb-1.5 block text-sm font-semibold text-gray-900">Website URL</label>
              <input id="website_url"
                type="url"
                value={data.website_url}
                onChange={(e) => update("website_url", e.target.value)}
                placeholder="https://www.yourshop.co.uk"
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label htmlFor="instagram" className="mb-1.5 block text-sm font-semibold text-gray-900">Instagram handle</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">@</span>
              <input id="instagram"
                type="text"
                value={data.instagram}
                onChange={(e) => update("instagram", e.target.value)}
                placeholder="yourshopname"
                className={`${inputClass} pl-8`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="facebook" className="mb-1.5 block text-sm font-semibold text-gray-900">Facebook page URL</label>
            <input id="facebook"
              type="text"
              value={data.facebook}
              onChange={(e) => update("facebook", e.target.value)}
              placeholder="https://facebook.com/yourshop or page name"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="google_maps" className="mb-1.5 block text-sm font-semibold text-gray-900">Google Maps / Google Business Profile link</label>
            <input id="google_maps"
              type="text"
              value={data.google_maps}
              onChange={(e) => update("google_maps", e.target.value)}
              placeholder="Paste your Google Maps link or business name"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-gray-400">Search your business on Google Maps and paste the link here</p>
          </div>
        </div>
      )}

      {/* Contact details */}
      {step === 6 && (
        <div className="space-y-6">
          {title("Who are we pricing this for?", "Your plan and price are on the next screen.")}
          <div>
            <label htmlFor="name" className="mb-1.5 block text-sm font-semibold text-gray-900">Your name</label>
            <input id="name" type="text" value={data.name} onChange={(e) => update("name", e.target.value)} required className={inputClass} />
          </div>
          <div>
            <label htmlFor="business_name" className="mb-1.5 block text-sm font-semibold text-gray-900">Business name</label>
            <input id="business_name" type="text" value={data.business_name} onChange={(e) => update("business_name", e.target.value)} required className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-gray-900">Email</label>
              <input id="email" type="email" value={data.email} onChange={(e) => update("email", e.target.value)} required className={inputClass} />
            </div>
            <div>
              <label htmlFor="phone" className="mb-1.5 block text-sm font-semibold text-gray-900">Phone (optional)</label>
              <input id="phone" type="tel" value={data.phone} onChange={(e) => update("phone", e.target.value)} className={inputClass} />
            </div>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
            <label className="flex items-start gap-3 text-sm text-gray-600">
              <input type="checkbox" required checked={data.consent} onChange={(e) => update("consent", e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-500 focus:ring-emerald-500/20" />
              <span>
                I consent to Apptmint storing my details to price a plan and contact me about it.
                My data will be retained for 2 years and I can request deletion at any time.
                See our <a href="/privacy/" className="font-medium text-emerald-600 hover:underline">privacy policy</a>.
              </span>
            </label>
          </div>
        </div>
      )}

      {step === RESULTS && score && (
        <div className="space-y-8">
          {title(`${data.business_name}: ${plan.name}`)}
          {!saved && (
            <div role="alert" className="rounded-lg border-2 border-red-300 bg-red-50 p-5 text-base text-red-900">
              <p>Your details did not reach us, so we can't call you back yet.</p>
              <button type="button" onClick={handleSubmit} disabled={loading} className="mt-3 cursor-pointer font-bold underline">{loading ? "Sending" : "Send them again"}</button>
            </div>
          )}
          <div className="rounded-xl border-2 border-emerald-500 p-6">
            <p className="text-5xl font-black tabular-nums text-gray-900">£{plan.monthly}<span className="text-lg font-medium text-gray-600"> a month</span></p>
            {plan.upfront > 0 && <p className="mt-1 text-lg font-semibold text-gray-900">and £{plan.upfront} once, for the website</p>}
            <ul className="mt-6 space-y-4 text-base text-gray-700">
              <li><strong className="text-gray-900">{plan.name}, £{plan.price} a month.</strong> {data.staff > 1 ? `All ${data.staff} of you, ${each(plan.price, data.staff)} each. Take someone on and it stays £${plan.price}.` : "Unlimited bookings."}</li>
              {plan.extras.map((x) => (
                <li key={x.name}><strong className="text-gray-900">{x.name}, £{x.monthly} a month{x.upfront ? ` and £${x.upfront} once` : ""}.</strong> {x.why} Optional.</li>
              ))}
            </ul>
            {data.locations > 1 && <p className="mt-4 text-base text-gray-700">This is the price for one shop. We will confirm the price for all {data.locations}.</p>}
          </div>
          <div>
            <h4 className="font-bold text-gray-900">Getting found online: {score.digital_presence} out of 40</h4>
            <ul className="mt-3 space-y-3">
              {score.recommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-gray-600">
                  <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                  {rec}
                </li>
              ))}
            </ul>
          </div>

          <a href="/pricing/" className="inline-flex rounded-lg bg-emerald-700 px-6 py-3 text-base font-semibold text-white hover:bg-emerald-800">See what each plan includes</a>
        </div>
      )}

      {step < RESULTS && (
        <div className="mt-10 flex items-center justify-between">
          {step > 0 ? <button type="button" onClick={() => setStep(step - 1)} className="cursor-pointer py-3 text-base font-medium text-gray-600 hover:text-gray-900">Back</button> : <span />}
          <button type="submit" disabled={!canProceed || loading} className="cursor-pointer rounded-lg bg-emerald-700 px-8 py-3 text-base font-semibold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-40">
            {step < RESULTS - 1 ? "Next" : loading ? "Working it out" : "Show my price"}
          </button>
        </div>
      )}
    </form>
  );
}
