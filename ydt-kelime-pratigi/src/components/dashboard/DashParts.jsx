import { useEffect, useRef, useState } from "react";
import Icon from "../Icon";
import { heatLevel } from "../../utils/dashboardStats";

const nf = new Intl.NumberFormat("tr-TR");
const fmt = (n) => nf.format(n || 0);
const nf1 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

/** Başlıklı kart. */
function Card({ id, icon, title, meta, className = "", children, action }) {
  return (
    <section className={`dsh-card ${className}`} aria-labelledby={id}>
      <header className="dsh-card-head">
        <h2 id={id} className="dsh-h2">{icon ? <Icon name={icon} size={16} /> : null}{title}</h2>
        {meta ? <span className="dsh-meta">{meta}</span> : null}
        {action}
      </header>
      {children}
    </section>
  );
}

function Ring({ pct, size = 64, stroke = 6, tone = "brand", children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className={`dsh-ring dsh-ring--${tone}`} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="dsh-ring-bg" />
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="dsh-ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, pct) / 100)} />
      </svg>
      <span className="dsh-ring-in">{children}</span>
    </span>
  );
}

/** Üstteki dört özet kart. */
export function KpiRow({ s, goal, onGoalChange }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(goal);
  const save = () => {
    const v = Math.max(5, Math.min(200, Number(val) || 20));
    onGoalChange(v);
    setEditing(false);
  };
  const last7 = s.days.slice(-7);
  const d = s.accuracyDelta;
  const goalDone = s.today.studied >= s.today.goal;

  return (
    <div className="dsh-kpis">
      <div className="dsh-card dsh-kpi">
        <Ring pct={s.today.pct} tone={goalDone ? "ok" : "brand"}>
          {goalDone ? <Icon name="check" size={20} /> : <b>%{s.today.pct}</b>}
        </Ring>
        <div className="dsh-kpi-body">
          <span className="dsh-kpi-label">Bugün</span>
          <strong className="dsh-kpi-value">{fmt(s.today.studied)}<small> / {fmt(s.today.goal)}</small></strong>
          {editing ? (
            <span className="dsh-goal-edit">
              <input type="number" min={5} max={200} value={val} aria-label="Günlük hedef" autoFocus onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }} />
              <button type="button" onClick={save} aria-label="Hedefi kaydet"><Icon name="check" size={16} /></button>
            </span>
          ) : (
            <button type="button" className="dsh-kpi-sub dsh-link" onClick={() => { setVal(s.today.goal); setEditing(true); }}>
              {goalDone ? "Hedef tamam" : `${fmt(s.today.left)} kelime kaldı`} · <Icon name="pen" size={12} /> hedef
            </button>
          )}
        </div>
      </div>

      <div className="dsh-card dsh-kpi">
        <span className={`dsh-kpi-icon ${s.streak.current ? "is-hot" : ""}`}><Icon name="flame" size={22} /></span>
        <div className="dsh-kpi-body">
          <span className="dsh-kpi-label">Seri</span>
          <strong className="dsh-kpi-value">{fmt(s.streak.current)}<small> gün</small></strong>
          <span className="dsh-week-dots" aria-label="Son 7 gün">
            {last7.map((x) => (
              <i key={x.key} className={x.studied ? "is-on" : ""} title={`${x.dateLabel}: ${x.studied} kelime`}>{x.label.charAt(0)}</i>
            ))}
          </span>
        </div>
      </div>

      <div className="dsh-card dsh-kpi">
        <span className="dsh-kpi-icon is-ok"><Icon name="book" size={22} /></span>
        <div className="dsh-kpi-body">
          <span className="dsh-kpi-label">Öğrenilen kelime</span>
          <strong className="dsh-kpi-value">{fmt(s.totals.mastered)}</strong>
          <span className="dsh-kpi-sub">
            {s.pace.newLast14 ? <><b className="is-up">+{fmt(s.pace.newLast14)}</b> son 14 günde</> : "Son 14 günde yeni kelime yok"}
          </span>
        </div>
      </div>

      <div className="dsh-card dsh-kpi">
        <Ring pct={s.week.accuracy} tone="ok">
          <b>%{s.week.accuracy}</b>
        </Ring>
        <div className="dsh-kpi-body">
          <span className="dsh-kpi-label">Doğruluk · 7 gün</span>
          <strong className="dsh-kpi-value">{fmt(s.week.known)}<small> / {fmt(s.week.studied)}</small></strong>
          <span className="dsh-kpi-sub">
            {d === null ? "Geçen haftayla karşılaştırma yok" : d === 0 ? "Geçen haftayla aynı" : (
              <><b className={d > 0 ? "is-up" : "is-down"}>{d > 0 ? "+" : "−"}{Math.abs(d)} puan</b> geçen haftaya göre</>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Son 26 haftanın çalışma takvimi. */
export function ActivityCard({ s, compact = false }) {
  const scroller = useRef(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  const weeks = compact ? s.heatmap.slice(-17) : s.heatmap;
  const months = compact ? s.heatMonths.slice(-17) : s.heatMonths;
  const active = weeks.flat().filter((c) => c.studied).length;
  return (
    <Card id={compact ? "dsh-act-c" : "dsh-act"} icon="calendar" title="Çalışma takvimi" meta={`Son ${compact ? 4 : 6} ay · ${fmt(active)} aktif gün`}>
      <div className="dsh-heat-scroll" ref={scroller}>
        <div className="dsh-heat" style={{ "--weeks": weeks.length }}>
          <span className="dsh-heat-corner" />
          {months.map((m, i) => <span key={`m${i}`} className="dsh-heat-month">{m}</span>)}
          {["Pzt", "", "Çar", "", "Cum", "", ""].map((label, r) => (
            <div key={`r${r}`} className="dsh-heat-row">
              <span className="dsh-heat-day">{label}</span>
              {weeks.map((col) => {
                const c = col[r];
                return (
                  <i
                    key={c.key}
                    className={`dsh-heat-cell l${heatLevel(c.studied, s.heatMax)} ${c.future ? "is-future" : ""}`}
                    title={c.future ? "" : `${c.label}: ${c.studied ? `${c.studied} kelime, ${c.known} biliyorum` : "çalışma yok"}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="dsh-heat-legend" aria-hidden="true">
        <span>Az</span>
        {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`dsh-heat-cell l${l}`} />)}
        <span>Çok</span>
      </div>
    </Card>
  );
}

/** Son 7 / 30 günün çubuk grafiği (bilinen + tekrar). */
export function DailyChart({ s }) {
  const [range, setRange] = useState(14);
  const days = s.days.slice(-range);
  const max = Math.max(...days.map((d) => d.studied), 1);
  const total = days.reduce((a, d) => a + d.studied, 0);
  const known = days.reduce((a, d) => a + d.known, 0);
  const activeDays = days.filter((d) => d.studied).length;
  return (
    <Card
      id="dsh-chart"
      icon="chart"
      title="Günlük çalışma"
      action={
        <div className="dsh-seg" role="group" aria-label="Aralık">
          {[7, 14, 30].map((n) => (
            <button key={n} type="button" className={range === n ? "is-on" : ""} aria-pressed={range === n} onClick={() => setRange(n)}>{n} gün</button>
          ))}
        </div>
      }
    >
      <div className="dsh-chart-sum">
        <span><strong>{fmt(total)}</strong> kelime</span>
        <span><strong>{activeDays ? nf1.format(total / activeDays) : 0}</strong> çalıştığın gün başına</span>
        <span><strong>%{total ? Math.round((known / total) * 100) : 0}</strong> doğru</span>
      </div>
      <div className={`dsh-bars ${range === 30 ? "is-dense" : ""}`} role="img" aria-label={`Son ${range} günde ${total} kelime`}>
        {days.map((d) => (
          <div key={d.key} className={`dsh-bar ${d.isToday ? "is-today" : ""}`} title={`${d.dateLabel}: ${d.studied} kelime (${d.known} biliyorum)`}>
            <div className="dsh-bar-track">
              <span className="dsh-bar-bad" style={{ height: `${((d.studied - d.known) / max) * 100}%` }} />
              <span className="dsh-bar-ok" style={{ height: `${(d.known / max) * 100}%` }} />
            </div>
            <span className="dsh-bar-label">{range === 30 ? (d.isToday || d.label === "Pzt" ? d.dateLabel.split(" ")[0] : "") : range === 14 ? d.label.slice(0, 2) : d.label}</span>
          </div>
        ))}
      </div>
      <div className="dsh-legend">
        <span><i className="dot dot--good" /> Biliyorum</span>
        <span><i className="dsh-dot-blue" /> Tekrar edilecek</span>
      </div>
    </Card>
  );
}

/** Seviye başına öğrenilen kelime oranı ve YDT tahmini. */
export function LevelsCard({ s, onLevel }) {
  const p = s.pace;
  let eta;
  if (!p.ydtTotal) eta = null;
  else if (!p.ydtLeft) eta = "YDT listesindeki bütün kelimeleri biliyorsun.";
  else if (p.etaDays) {
    const months = p.etaDays / 30;
    const when = p.etaDays < 60 ? `yaklaşık ${fmt(p.etaDays)} günde` : `yaklaşık ${nf1.format(months)} ayda`;
    eta = `Son iki haftadaki hızınla (günde ${nf1.format(p.perDay)} yeni kelime) kalan ${fmt(p.ydtLeft)} kelimeyi ${when} bitirirsin.`;
  } else eta = `Günde 20 yeni kelimeyle kalan ${fmt(p.ydtLeft)} kelime yaklaşık ${fmt(Math.ceil(p.ydtLeft / 20))} gün sürer.`;

  return (
    <Card id="dsh-levels" icon="layers" title="Seviye kapsaması" meta="Son cevabın 'biliyorum' olan kelimeler">
      {p.ydtTotal ? (
        <div className="dsh-ydt">
          <Ring pct={p.ydtPct} size={76} stroke={7}><b>%{p.ydtPct}</b></Ring>
          <div>
            <strong>YDT kelimeleri: {fmt(p.ydtMastered)} / {fmt(p.ydtTotal)}</strong>
            {eta ? <p>{eta}</p> : null}
          </div>
        </div>
      ) : null}
      <ul className="dsh-levels">
        {s.levels.map((l) => (
          <li key={l.level}>
            <button type="button" className="dsh-level" onClick={() => onLevel?.(l.level)} aria-label={`${l.level} çalış: ${l.mastered} / ${l.total} kelime`}>
              <span className={`dsh-lvl dsh-lvl--${l.level}`}>{l.level}</span>
              <span className="dsh-level-bar"><span style={{ width: `${Math.max(l.mastered ? 2 : 0, l.pct)}%` }} /></span>
              <span className="dsh-level-num">{fmt(l.mastered)}<small> / {fmt(l.total)}</small></span>
              <span className="dsh-level-pct">%{l.pct}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Hangi saatlerde çalışıyor ve ne kadar isabetli. */
export function HabitsCard({ s }) {
  const max = Math.max(...s.hours.map((h) => h.studied), 1);
  return (
    <Card id="dsh-habits" icon="target" title="Çalışma alışkanlıkların">
      {s.busiest ? (
        <p className="dsh-insight">
          En çok <b>{s.busiest.label.toLocaleLowerCase("tr-TR")}</b> çalışıyorsun.
          {s.sharpest && s.sharpest.id !== s.busiest.id ? <> En isabetli olduğun saatler ise <b>{s.sharpest.label.toLocaleLowerCase("tr-TR")}</b> (%{s.sharpest.accuracy} doğru).</> : null}
        </p>
      ) : null}
      <ul className="dsh-hours">
        {s.hours.map((h) => (
          <li key={h.id}>
            <span className="dsh-hours-name">{h.label}<small>{h.range}</small></span>
            <span className="dsh-hours-bar"><span style={{ width: `${(h.studied / max) * 100}%` }} /></span>
            <span className="dsh-hours-num">{fmt(h.studied)}</span>
            <span className="dsh-hours-acc">{h.studied ? `%${h.accuracy}` : "–"}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const MODULES = [
  { id: "synonyms", view: "synonyms", icon: "repeat", label: "Eş anlamlılar" },
  { id: "phrasal", view: "phrasal-verbs", icon: "puzzle", label: "Phrasal verbs" },
  { id: "speaking", view: "speaking", icon: "mic", label: "Konuşma" },
];

export function ModulesCard({ s, onOpen }) {
  return (
    <Card id="dsh-mods" icon="grid" title="Modüller">
      <ul className="dsh-mods">
        {MODULES.map((m) => {
          const x = s.modules[m.id];
          return (
            <li key={m.id}>
              <button type="button" className="dsh-mod" onClick={() => onOpen(m.view)}>
                <span className="dsh-mod-icon"><Icon name={m.icon} size={18} /></span>
                <span className="dsh-mod-body">
                  <strong>{m.label}</strong>
                  <span>{x.attempted ? `${fmt(x.attempted)} soru · en iyi seri ${fmt(x.bestStreak)}` : "Henüz başlamadın"}</span>
                  <span className="dsh-mod-bar"><span style={{ width: `${x.accuracy}%` }} /></span>
                </span>
                <span className="dsh-mod-rate">{x.attempted ? `%${x.accuracy}` : ""}</span>
                <Icon name="chevronRight" size={16} />
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Zorlanılan ve son çalışılan kelimeler. */
export function WordsCard({ s, wrongCount, speak, onPractice, onWrongList }) {
  const [tab, setTab] = useState(s.hardest.length ? "hard" : "recent");
  const list = tab === "hard" ? s.hardest : s.recent;
  return (
    <Card
      id="dsh-words"
      icon="book"
      title="Kelimelerin"
      action={
        <div className="dsh-seg" role="tablist" aria-label="Kelime listesi">
          <button type="button" role="tab" aria-selected={tab === "hard"} className={tab === "hard" ? "is-on" : ""} onClick={() => setTab("hard")}>Zorlandıkların</button>
          <button type="button" role="tab" aria-selected={tab === "recent"} className={tab === "recent" ? "is-on" : ""} onClick={() => setTab("recent")}>Son çalıştıkların</button>
        </div>
      }
    >
      {list.length ? (
        <ul className="dsh-words">
          {list.map((w) => (
            <li key={w.term} className="dsh-word">
              <button type="button" className="dsh-word-say" onClick={() => speak?.({ term: w.term })} aria-label={`${w.term} telaffuzunu dinle`}>
                <Icon name="volume" size={15} />
              </button>
              <span className="dsh-word-text">
                <strong>{w.term}</strong>
                <span>{w.meaning || "—"}</span>
              </span>
              {w.level ? <span className={`dsh-lvl dsh-lvl--${w.level}`}>{w.level}</span> : null}
              {tab === "hard" ? (
                <span className={`dsh-word-state ${w.nowKnown ? "is-ok" : ""}`}>{w.nowKnown ? "Artık biliyorsun" : `${w.count} kez`}</span>
              ) : (
                <span className={`dsh-word-state ${w.known ? "is-ok" : "is-rev"}`}>{w.known ? "Biliyorum" : "Tekrar"}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="dsh-muted">{tab === "hard" ? "Henüz zorlandığın kelime yok. Bilmediğin kelimeler burada toplanır." : "Kart çalıştıkça son kelimelerin burada görünür."}</p>
      )}
      <div className="dsh-card-foot">
        {tab === "hard" && s.hardest.length ? (
          <button type="button" className="dsh-btn dsh-btn--primary" onClick={() => onPractice(s.hardest.filter((w) => !w.nowKnown).map((w) => w.term))} disabled={!s.hardest.some((w) => !w.nowKnown)}>
            <Icon name="repeat" size={16} /> Bunlarla çalış
          </button>
        ) : null}
        <button type="button" className="dsh-btn" onClick={onWrongList}>
          Tekrar listesi ({fmt(wrongCount)}) <Icon name="chevronRight" size={16} />
        </button>
      </div>
    </Card>
  );
}

/** Seviye (XP) ve kişisel rekorlar. */
export function RecordsCard({ s }) {
  const x = s.xp;
  const rows = [
    { icon: "flame", label: "En uzun seri", value: `${fmt(s.streak.best)} gün` },
    { icon: "trophy", label: "En verimli gün", value: s.totals.bestDay ? `${fmt(s.totals.bestDay.studied)} kelime` : "–", sub: s.totals.bestDay?.label },
    { icon: "layers", label: "Toplam cevap", value: fmt(s.totals.answers) },
    { icon: "book", label: "Farklı kelime", value: fmt(s.totals.distinct) },
    { icon: "calendar", label: "Aktif gün", value: fmt(s.totals.activeDays) },
  ];
  return (
    <section className="dsh-card dsh-side-card" aria-labelledby="dsh-rec">
      <div className="dsh-xp">
        <span className="dsh-xp-badge"><Icon name="crown" size={18} /></span>
        <div>
          <span className="dsh-kpi-label">Seviye {x.index + 1}</span>
          <strong>{x.label}</strong>
        </div>
        <span className="dsh-xp-pts">{fmt(x.xp)} XP</span>
      </div>
      <div className="dsh-xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={x.pct} aria-label="Sonraki seviye"><span style={{ width: `${x.pct}%` }} /></div>
      <p className="dsh-xp-next">{x.nextLabel ? `${x.nextLabel} seviyesine ${fmt(x.toNext)} XP` : "En yüksek seviyedesin"}</p>
      <h2 id="dsh-rec" className="dsh-h2 dsh-h2--sm">Rekorların</h2>
      <ul className="dsh-records">
        {rows.map((r) => (
          <li key={r.label}>
            <Icon name={r.icon} size={15} />
            <span>{r.label}{r.sub ? <small>{r.sub}</small> : null}</span>
            <strong>{r.value}</strong>
          </li>
        ))}
      </ul>
      <p className="dsh-xp-how">XP: her bilinen kelime 10, eş anlamlı 15, phrasal verb 20, konuşma 25 puan.</p>
    </section>
  );
}
