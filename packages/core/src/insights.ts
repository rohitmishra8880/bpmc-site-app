// AI Insights (Phase 4) — bina bahari AI (Rohit: free, data bahar nahi). Sawaal (Hinglish / English / हिंदी) pehchaan ke
// server ke asli hisab se jawab. Samajh na aaye to bana ke jawab nahi — kaunse sawaal poochh sakte hain, woh batao.
import { formatINR, formatQtyShort } from "./money";
import type { PeriodReport } from "./period";

export type InsightId = "TODAY" | "DIESEL" | "BREAKDOWN" | "OVERDUE" | "TOP_BAKAYA" | "LOW_STOCK" | "WITH_CONTRACTORS" | "LABOUR" | "WORK";
export type InsightPeriod = "TODAY" | "WEEK" | "MONTH";

export interface InsightAnswer {
  title: string;
  lines: string[];
  empty?: boolean;
}

/** Taiyaar sawaal (button) */
export const INSIGHT_QUESTIONS: { id: InsightId; period: InsightPeriod | null; label: string }[] = [
  { id: "TODAY", period: "TODAY", label: "Today's summary" },
  { id: "DIESEL", period: "WEEK", label: "Diesel used this week" },
  { id: "BREAKDOWN", period: "MONTH", label: "Machine breakdowns this month" },
  { id: "LABOUR", period: "WEEK", label: "Labour this week" },
  { id: "WORK", period: "MONTH", label: "Work done this month" },
  { id: "OVERDUE", period: null, label: "Overdue payments" },
  { id: "TOP_BAKAYA", period: null, label: "Highest bakaya" },
  { id: "LOW_STOCK", period: null, label: "Low stock" },
  { id: "WITH_CONTRACTORS", period: null, label: "Items with contractors" },
];

const DEFAULT_PERIOD: Record<InsightId, InsightPeriod | null> = {
  TODAY: "TODAY", DIESEL: "WEEK", BREAKDOWN: "WEEK", LABOUR: "WEEK", WORK: "WEEK", OVERDUE: null, TOP_BAKAYA: null, LOW_STOCK: null, WITH_CONTRACTORS: null,
};

const has = (t: string, re: RegExp) => re.test(t);

/** Sawaal → kaunsa jawab + kis avadhi ka. Kram zaroori: khaas pehle. */
export function matchInsight(text: string): { id: InsightId; period: InsightPeriod | null } | null {
  const t = text.toLowerCase();
  let id: InsightId | null = null;
  if (has(t, /diesel|डीज़ल|डीजल|fuel|petrol/)) id = "DIESEL";
  else if (has(t, /breakdown|khadi|khari|kharab|खराब|खड़ी|band (rahi|padi|hai)|repair/)) id = "BREAKDOWN";
  else if (has(t, /(thekedar|contractor|ठेकेदार).*(saman|सामान|paas|पास|item)|not returned|wapas nahi|वापस नहीं|saman.*(paas|pada)/)) id = "WITH_CONTRACTORS";
  else if (has(t, /(sabse|top|most|highest|zyada|jyada|ज़्यादा|सबसे).*(bakaya|बकाया|udhaar|उधार|due)|(bakaya|बकाया).*(sabse|zyada|ज़्यादा)/)) id = "TOP_BAKAYA";
  else if (has(t, /overdue|bakaya|बकाया|udhaar|उधार|payment|bhugtan|भुगतान|dena hai/)) id = "OVERDUE";
  else if (has(t, /stock|स्टॉक|khatam|ख़त्म|low|kam hai|cement|सीमेंट|reti|रेती|gitti|गिट्टी|maal/)) id = "LOW_STOCK";
  else if (has(t, /labour|labor|mazdoor|majdoor|मजदूर|mistri|मिस्त्री|kuli|कुली|reja|रेजा|haazri|hazri|हाज़िरी|attendance|staff/)) id = "LABOUR";
  else if (has(t, /kaam|kam hua|काम|work|concrete|कंक्रीट|shuttering|steel|excavation|m3|m³|naap/)) id = "WORK";
  else if (has(t, /aaj|आज|today|summary|saransh|सारांश|haal/)) id = "TODAY";
  if (!id) return null;
  let period = DEFAULT_PERIOD[id];
  if (period) {
    if (has(t, /mahin|mahine|month|महीन|मास/)) period = "MONTH";
    else if (has(t, /hafta|hafte|week|हफ्त|सप्ताह/)) period = "WEEK";
    else if (has(t, /aaj|आज|today/)) period = "TODAY";
  }
  return { id, period };
}

const n = formatQtyShort;
const TITLES: Record<InsightId, string> = {
  TODAY: "Summary", DIESEL: "Diesel", BREAKDOWN: "Machine breakdowns", LABOUR: "Labour & staff", WORK: "Work done",
  OVERDUE: "Overdue payments", TOP_BAKAYA: "Highest bakaya", LOW_STOCK: "Low stock", WITH_CONTRACTORS: "Items with contractors",
};

/** Avadhi wale jawab (server ke din ke hisab ka jod — buildPeriodReport) */
export function insightFromPeriod(id: "TODAY" | "DIESEL" | "BREAKDOWN" | "LABOUR" | "WORK", r: PeriodReport, periodText: string): InsightAnswer {
  const title = `${TITLES[id]} — ${periodText}`;
  if (r.empty) return { title, lines: ["No entries in this period."], empty: true };
  const diesel = r.stock.find((x) => x.name.toLowerCase().startsWith("diesel"));
  const lines: string[] = [];
  if (id === "DIESEL") {
    if (!diesel) return { title, lines: ["No diesel entries in this period."], empty: true };
    lines.push(`Diesel used: ${n(diesel.uses)} L · received: ${n(diesel.inward)} L · balance: ${n(diesel.closing)} L (opening ${n(diesel.opening)} L)`);
    const by = r.machines.filter((m) => m.dieselLtr > 0).sort((a, b) => b.dieselLtr - a.dieselLtr);
    if (by.length) lines.push(`By machine: ${by.map((m) => `${m.name} ${n(m.dieselLtr)} L`).join(" · ")}`);
  } else if (id === "BREAKDOWN") {
    const down = r.machines.filter((m) => m.breakdownDays > 0).sort((a, b) => b.breakdownDays - a.breakdownDays);
    if (!down.length) lines.push("No machine breakdown in this period ✓");
    for (const m of down) lines.push(`${m.name} — ${m.breakdownDays} day${m.breakdownDays > 1 ? "s" : ""} in breakdown (worked ${m.workedDays} day${m.workedDays === 1 ? "" : "s"})`);
  } else if (id === "LABOUR") {
    const t = r.labour.totals;
    lines.push(`Labour: ${n(t.total)} man-days (Mistri ${n(t.mistri)} · Kuli ${n(t.kuli)} · Reja ${n(t.reja)})`);
    if (r.labour.rows.length) lines.push(r.labour.rows.map((x) => `${x.contractor} ${n(x.total)}`).join(" · "));
    lines.push(`Staff: ${n(r.staff.staffDays)} staff-days`);
  } else if (id === "WORK") {
    if (!r.work.length) lines.push("No work entered in this period.");
    for (const w of r.work) lines.push(`${w.type}: ${n(w.qty)} ${w.unit}`);
  } else {
    lines.push(`Labour: ${n(r.labour.totals.total)} · Staff: ${n(r.staff.staffDays)}`);
    if (diesel) lines.push(`Diesel balance: ${n(diesel.closing)} L (used ${n(diesel.uses)} L)`);
    if (r.machines.length) lines.push(`Machines: ${r.machines.filter((m) => m.workedDays > 0).length} worked · ${r.machines.filter((m) => m.breakdownDays > 0).length} in breakdown`);
    if (r.work.length) lines.push(`Work: ${r.work.map((w) => `${w.type} ${n(w.qty)} ${w.unit}`).join(" · ")}`);
  }
  return { title, lines };
}

/** Bakaya (ledgerSummary.parties): overdue sirf party ka (thekedar RA bill se — Rohit); sabse zyada bakaya sab ka */
export function insightParties(id: "OVERDUE" | "TOP_BAKAYA", parties: Record<string, { name: string; kind?: string | null; bakayaPaise: number; overduePaise: number }>): InsightAnswer {
  const all = Object.values(parties);
  if (id === "OVERDUE") {
    const list = all.filter((p) => p.kind !== "CONTRACTOR" && p.overduePaise > 0).sort((a, b) => b.overduePaise - a.overduePaise);
    if (!list.length) return { title: TITLES.OVERDUE, lines: ["No overdue payment to any party ✓"] };
    const total = list.reduce((s, p) => s + p.overduePaise, 0);
    return { title: TITLES.OVERDUE, lines: [...list.map((p) => `${p.name}: ${formatINR(p.overduePaise)} overdue (bakaya ${formatINR(p.bakayaPaise)})`), `Total overdue: ${formatINR(total)}`] };
  }
  const list = all.filter((p) => p.bakayaPaise > 0).sort((a, b) => b.bakayaPaise - a.bakayaPaise);
  if (!list.length) return { title: TITLES.TOP_BAKAYA, lines: ["No bakaya ✓"] };
  const total = list.reduce((s, p) => s + p.bakayaPaise, 0);
  return { title: TITLES.TOP_BAKAYA, lines: [...list.slice(0, 5).map((p) => `${p.name}: ${formatINR(p.bakayaPaise)}${p.kind === "CONTRACTOR" ? " (contractor)" : ""}`), `Total bakaya: ${formatINR(total)}`] };
}

/** Stock kam — alerts/current se (LOW_MATERIAL, STORE_LOW) */
export function insightLowStock(alerts: { kind: string; text: string }[]): InsightAnswer {
  const list = alerts.filter((a) => a.kind === "LOW_MATERIAL" || a.kind === "STORE_LOW").map((a) => a.text);
  return { title: TITLES.LOW_STOCK, lines: list.length ? list : ["Nothing is below its low-stock limit ✓"] };
}

/** Thekedar ke paas pada saman — storeSummary.holdings */
export function insightHoldings(holdings: { contractorId: string; itemId: string; qty: number; days: number }[], contractorNames: Record<string, string>, itemNames: Record<string, string>): InsightAnswer {
  if (!holdings.length) return { title: TITLES.WITH_CONTRACTORS, lines: ["No store item is with any contractor ✓"] };
  const lines = [...holdings]
    .sort((a, b) => b.days - a.days)
    .map((h) => `${h.contractorId === "COMPANY" ? "Company" : (contractorNames[h.contractorId] ?? h.contractorId)}: ${itemNames[h.itemId] ?? h.itemId} × ${n(h.qty)} (${h.days} day${h.days === 1 ? "" : "s"})`);
  return { title: TITLES.WITH_CONTRACTORS, lines };
}
