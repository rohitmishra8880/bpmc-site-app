import { describe, expect, it } from "vitest";
import { insightFromPeriod, insightHoldings, insightLowStock, insightParties, matchInsight } from "./insights";
import type { PeriodReport } from "./period";

const report = (o: Partial<PeriodReport> = {}): PeriodReport => ({
  kind: "WEEK", from: "2026-11-16", to: "2026-11-22", upto: "2026-11-19", projectName: "EMRS Keshkal", empty: false, daysCounted: 4, daysWithEntries: 3,
  labour: { rows: [{ contractor: "Company", mistri: 2, kuli: 2, reja: 6, total: 10 }, { contractor: "Suraj", mistri: 3, kuli: 5, reja: 0, total: 8 }], totals: { mistri: 5, kuli: 7, reja: 6, total: 18 } },
  staff: { present: 5, halfDay: 1, absent: 0, staffDays: 5.5 },
  stock: [{ name: "Diesel", unit: "Ltr", opening: 246, inward: 600, uses: 300, closing: 546 }],
  machines: [
    { name: "JCB 3DX", workedDays: 1, breakdownDays: 2, hours: 6.5, hoursText: "6h 30m", dieselLtr: 60, amountPaise: 800000 },
    { name: "Poclain 210", workedDays: 3, breakdownDays: 0, hours: 22, hoursText: "22h 0m", dieselLtr: 240, amountPaise: null },
  ],
  work: [{ type: "Concrete", qty: 130.5, unit: "M³" }],
  dpr: { locked: 2, draft: 1, none: 1 },
  ...o,
});

describe("sawaal pehchaanna (Hinglish / English / हिंदी)", () => {
  it("diesel, breakdown, bakaya, stock, saman, labour, kaam, aaj", () => {
    expect(matchInsight("is hafte diesel kitna laga?")).toEqual({ id: "DIESEL", period: "WEEK" });
    expect(matchInsight("Which machine was in breakdown this month")).toEqual({ id: "BREAKDOWN", period: "MONTH" });
    expect(matchInsight("kaun si machine khadi rahi")).toEqual({ id: "BREAKDOWN", period: "WEEK" });
    expect(matchInsight("kiska bakaya overdue hai")).toEqual({ id: "OVERDUE", period: null });
    expect(matchInsight("sabse zyada bakaya kiska")).toEqual({ id: "TOP_BAKAYA", period: null });
    expect(matchInsight("cement ka stock kam hai kya")).toEqual({ id: "LOW_STOCK", period: null });
    expect(matchInsight("thekedar ke paas kya saman pada hai")).toEqual({ id: "WITH_CONTRACTORS", period: null });
    expect(matchInsight("इस महीने मजदूर कितने")).toEqual({ id: "LABOUR", period: "MONTH" });
    expect(matchInsight("is mahine kitna kaam hua")).toEqual({ id: "WORK", period: "MONTH" });
    expect(matchInsight("aaj ka summary")).toEqual({ id: "TODAY", period: "TODAY" });
  });
  it("samajh na aaye → null (bana ke jawab nahi)", () => {
    expect(matchInsight("weather kaisa hai")).toBeNull();
  });
});

describe("jawab — sirf asli hisab se", () => {
  it("diesel: kharch, aaya, bacha; machine-wise", () => {
    expect(insightFromPeriod("DIESEL", report(), "This week").lines).toEqual([
      "Diesel used: 300 L · received: 600 L · balance: 546 L (opening 246 L)",
      "By machine: Poclain 210 240 L · JCB 3DX 60 L",
    ]);
  });
  it("breakdown: sabse zyada din pehle; koi nahi to ✓", () => {
    expect(insightFromPeriod("BREAKDOWN", report(), "This week").lines).toEqual(["JCB 3DX — 2 days in breakdown (worked 1 day)"]);
    expect(insightFromPeriod("BREAKDOWN", report({ machines: [] }), "This week").lines).toEqual(["No machine breakdown in this period ✓"]);
  });
  it("labour, kaam, aaj ka summary", () => {
    expect(insightFromPeriod("LABOUR", report(), "This week").lines).toEqual(["Labour: 18 man-days (Mistri 5 · Kuli 7 · Reja 6)", "Company 10 · Suraj 8", "Staff: 5.5 staff-days"]);
    expect(insightFromPeriod("WORK", report(), "This month").lines).toEqual(["Concrete: 130.5 M³"]);
    expect(insightFromPeriod("TODAY", report(), "Today").lines).toEqual([
      "Labour: 18 · Staff: 5.5",
      "Diesel balance: 546 L (used 300 L)",
      "Machines: 2 worked · 1 in breakdown",
      "Work: Concrete 130.5 M³",
    ]);
  });
  it("khaali avadhi → saaf likha", () => {
    expect(insightFromPeriod("WORK", report({ empty: true, work: [] }), "This week")).toEqual({ title: "Work done — This week", lines: ["No entries in this period."], empty: true });
  });
  it("overdue sirf party ka (thekedar nahi); sabse zyada bakaya sab ka, kul ke saath", () => {
    const parties = {
      p1: { name: "Shree Traders", kind: "PARTY", bakayaPaise: 8000000, overduePaise: 5000000 },
      p2: { name: "HPCL", kind: "PARTY", bakayaPaise: 2540000, overduePaise: 2540000 },
      suraj: { name: "Suraj", kind: "CONTRACTOR", bakayaPaise: 75665000, overduePaise: 75665000 },
    };
    expect(insightParties("OVERDUE", parties).lines).toEqual(["Shree Traders: ₹50,000.00 overdue (bakaya ₹80,000.00)", "HPCL: ₹25,400.00 overdue (bakaya ₹25,400.00)", "Total overdue: ₹75,400.00"]);
    expect(insightParties("TOP_BAKAYA", parties).lines[0]).toBe("Suraj: ₹7,56,650.00 (contractor)");
    expect(insightParties("TOP_BAKAYA", parties).lines.at(-1)).toBe("Total bakaya: ₹8,62,050.00");
  });
  it("stock kam (alerts se) aur thekedar ke paas saman", () => {
    expect(insightLowStock([{ kind: "LOW_MATERIAL", text: "Cement: 0 Bags left (limit 50 Bags)" }, { kind: "OVERDUE", text: "x" }]).lines).toEqual(["Cement: 0 Bags left (limit 50 Bags)"]);
    expect(insightLowStock([]).lines).toEqual(["Nothing is below its low-stock limit ✓"]);
    expect(insightHoldings([{ contractorId: "suraj", itemId: "sheet", qty: 12, days: 24 }], { suraj: "Suraj" }, { sheet: "Sheet" }).lines).toEqual(["Suraj: Sheet × 12 (24 days)"]);
  });
});
