// AI Insights (Phase 4) — bina bahari AI: sawaal pehchaan ke (core matchInsight) server ke asli hisab se jawab. Data bahar nahi jaata.
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { useState } from "react";
import {
  buildPeriodReport, formatDate, insightFromPeriod, insightHoldings, insightLowStock, insightParties, INSIGHT_QUESTIONS, matchInsight, periodRange, toBusinessDateIST,
  type InsightAnswer, type InsightId, type InsightPeriod, type PeriodDay,
} from "@bpmc/core";
import { db } from "../lib/firebase";
import { useMaster } from "../lib/masters";
import { useProjects } from "../lib/projects";
import { errorText, PageHead } from "../lib/ui";

interface QA {
  q: string;
  a: InsightAnswer;
  at: string;
}

const HELP: InsightAnswer = {
  title: "I can answer these from your site data",
  lines: [
    "Diesel — e.g. \"is hafte diesel kitna laga\"",
    "Machine breakdowns — \"kaun si machine khadi rahi is mahine\"",
    "Labour / staff — \"is hafte mazdoor kitne\"",
    "Work done — \"is mahine kitna kaam hua\"",
    "Overdue / bakaya — \"kiska bakaya overdue hai\", \"sabse zyada bakaya\"",
    "Low stock — \"stock kam hai kya\"",
    "Items with contractors — \"thekedar ke paas kya saman hai\"",
    "Today's summary — \"aaj ka summary\"",
  ],
};

export function Insights() {
  const { current } = useProjects();
  const materials = useMaster("masters_materials");
  const machines = useMaster("masters_machines");
  const contractors = useMaster("masters_contractors");
  const storeItems = useMaster("masters_storeItems");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<QA[]>([]);
  if (!current) return <div className="card empty">Select a project first.</div>;
  const pid = current.id;
  const names = (rows: { id: string; name: string }[]) => Object.fromEntries(rows.map((r) => [r.id, r.name]));

  const answer = async (id: InsightId, period: InsightPeriod | null): Promise<InsightAnswer> => {
    if (id === "OVERDUE" || id === "TOP_BAKAYA") {
      const s = await getDoc(doc(db, "projects", pid, "ledgerSummary", "current"));
      return insightParties(id, (s.data()?.parties ?? {}) as Parameters<typeof insightParties>[1]);
    }
    if (id === "LOW_STOCK") {
      const s = await getDoc(doc(db, "projects", pid, "alerts", "current"));
      return insightLowStock((s.data()?.items ?? []) as { kind: string; text: string }[]);
    }
    if (id === "WITH_CONTRACTORS") {
      const s = await getDoc(doc(db, "projects", pid, "storeSummary", "current"));
      return insightHoldings((s.data()?.holdings ?? []) as Parameters<typeof insightHoldings>[0], names(contractors), names(storeItems));
    }
    const today = toBusinessDateIST(new Date());
    const p = period ?? "WEEK";
    const { from, to } = p === "TODAY" ? { from: today, to: today } : periodRange(p, today);
    const snap = await getDocs(query(collection(db, "projects", pid, "days"), where("date", ">=", from), where("date", "<=", to)));
    const byId = (rows: { id: string; name: string; baseUnit?: string }[]) => Object.fromEntries(rows.map((r) => [r.id, { name: r.name, baseUnit: r.baseUnit ?? null }]));
    const r = buildPeriodReport({
      kind: p === "MONTH" ? "MONTH" : "WEEK", from, to, upto: today, projectName: current.name,
      days: snap.docs.map((d) => ({ ...d.data(), date: String(d.data().date ?? d.id) }) as PeriodDay),
      materials: byId(materials as { id: string; name: string; baseUnit?: string }[]), machines: byId(machines), contractors: byId(contractors),
    });
    const periodText = p === "TODAY" ? `Today (${formatDate(today)})` : p === "WEEK" ? `This week (${formatDate(from)} – ${formatDate(to)})` : `This month (${formatDate(from).slice(3)})`;
    return insightFromPeriod(id, r, periodText);
  };

  const ask = async (q: string, preset?: { id: InsightId; period: InsightPeriod | null }) => {
    const m = preset ?? matchInsight(q);
    setBusy(true);
    try {
      const a = m ? await answer(m.id, m.period) : { ...HELP, title: `I did not understand "${q}". ${HELP.title}:` };
      setList((l) => [{ q, a, at: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) }, ...l].slice(0, 20));
      setText("");
    } catch (e) {
      setList((l) => [{ q, a: { title: "Could not get the answer", lines: [errorText(e)] }, at: "" }, ...l]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <PageHead title="AI Insights" sub={`${current.name} — ask in Hinglish, English or Hindi. Answers come only from your real site data (nothing is sent outside).`} />
      <form
        className="card pad"
        style={{ display: "grid", gap: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void ask(text.trim());
        }}
      >
        <div style={{ display: "flex", gap: 8 }}>
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder='e.g. "is hafte diesel kitna laga?"' aria-label="Your question" />
          <button className="btn primary" disabled={busy || !text.trim()}>{busy ? "…" : "Ask"}</button>
        </div>
        <div className="tabs" style={{ flexWrap: "wrap" }}>
          {INSIGHT_QUESTIONS.map((x) => (
            <button key={x.label} type="button" className="tab" disabled={busy} onClick={() => void ask(x.label, { id: x.id, period: x.period })}>
              {x.label}
            </button>
          ))}
        </div>
      </form>
      {list.length === 0 && <div className="card empty">Tap a question above or type your own.</div>}
      {list.map((x, i) => (
        <section className="card" key={i}>
          <div className="card-head">
            <div>
              <div className="small muted">You asked{x.at ? ` · ${x.at}` : ""}</div>
              <b>{x.q}</b>
            </div>
          </div>
          <div style={{ padding: "12px 16px", display: "grid", gap: 6 }}>
            <h2 style={{ fontSize: 16 }}>{x.a.title}</h2>
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
              {x.a.lines.map((l, j) => <li key={j}>{l}</li>)}
            </ul>
            <span className="small muted">From the server's calculation (alerts, khata, store, daily totals).</span>
          </div>
        </section>
      ))}
    </div>
  );
}
