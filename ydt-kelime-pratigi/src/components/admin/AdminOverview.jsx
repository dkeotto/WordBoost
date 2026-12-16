import Icon from "../Icon";

const nf = new Intl.NumberFormat("tr-TR");
const fmt = (n) => nf.format(Number(n) || 0);
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

function dayLabel(key) {
  const [, m, d] = String(key).split("-").map(Number);
  return `${d} ${MONTHS[(m || 1) - 1]}`;
}

function formatUptime(sec) {
  const s = Number(sec) || 0;
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d} gün ${h} sa`;
  if (h) return `${h} sa ${m} dk`;
  return `${m} dk`;
}

/** Yığılmış çubuk grafik. series: [{ key, label, color }] */
function Bars({ rows, series, height = 150, unit = "" }) {
  const max = Math.max(1, ...rows.map((r) => series.reduce((a, s) => a + (r[s.key] || 0), 0)));
  const dense = rows.length > 31;
  const every = rows.length > 31 ? 14 : rows.length > 14 ? 7 : 1;
  return (
    <div className="adm-chart">
      <div className={`adm-bars ${dense ? "is-dense" : ""}`} style={{ height }}>
        {rows.map((r, i) => {
          const total = series.reduce((a, s) => a + (r[s.key] || 0), 0);
          const tip = `${dayLabel(r.day)}: ${series.map((s) => `${s.label} ${fmt(r[s.key])}`).join(", ")}${unit}`;
          return (
            <div key={r.day} className={`adm-bar ${i === rows.length - 1 ? "is-today" : ""}`} title={tip}>
              <div className="adm-bar-track">
                {series.map((s) => (
                  <span key={s.key} style={{ height: `${((r[s.key] || 0) / max) * 100}%`, background: s.color }} />
                ))}
              </div>
              <span className="adm-bar-label">{(rows.length - 1 - i) % every === 0 ? dayLabel(r.day).split(" ")[0] : ""}</span>
              {total === max && total > 0 ? <em className="adm-bar-peak">{fmt(total)}</em> : null}
            </div>
          );
        })}
      </div>
      <div className="adm-legend">
        {series.map((s) => (
          <span key={s.key}><i style={{ background: s.color }} /> {s.label}</span>
        ))}
      </div>
    </div>
  );
}

/** Yatay oran çubukları. items: [{ label, value, sub? }] */
function Meter({ items, color = "var(--wb-primary)", empty = "Veri yok" }) {
  const max = Math.max(1, ...items.map((i) => i.value || 0));
  if (!items.length) return <p className="adm-muted">{empty}</p>;
  return (
    <ul className="adm-meter">
      {items.map((it) => (
        <li key={it.label}>
          <span className="adm-meter-label" title={it.label}>{it.label}</span>
          <span className="adm-meter-bar"><span style={{ width: `${((it.value || 0) / max) * 100}%`, background: color }} /></span>
          <span className="adm-meter-val">{fmt(it.value)}{it.sub ? <small> {it.sub}</small> : null}</span>
        </li>
      ))}
    </ul>
  );
}

function Kpi({ icon, label, value, sub, tone, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} className={`adm-card adm-kpi ${tone ? `adm-kpi--${tone}` : ""}`} onClick={onClick}>
      <span className="adm-kpi-icon"><Icon name={icon} size={18} /></span>
      <span className="adm-kpi-label">{label}</span>
      <strong className="adm-kpi-value">{value}</strong>
      {sub ? <span className="adm-kpi-sub">{sub}</span> : null}
    </Tag>
  );
}

function Card({ title, icon, meta, children, className = "", action }) {
  return (
    <section className={`adm-card adm-block ${className}`}>
      <header className="adm-block-head">
        <h3>{icon ? <Icon name={icon} size={16} /> : null}{title}</h3>
        {meta ? <span className="adm-block-meta">{meta}</span> : null}
        {action}
      </header>
      {children}
    </section>
  );
}

const MODULE_LABELS = { words: "Kelime kartları", synonyms: "Eş anlamlılar", phrasal: "Phrasal verbs", speaking: "Konuşma", test: "Test", quiz: "Quiz" };
const ROLE_LABELS = { student: "Öğrenci", teacher: "Öğretmen", admin: "Admin" };

/** Yönetim panelinin ilk sekmesi: her şey tek bakışta. */
export default function AdminOverview({ insights, insightsDays, onDays, insightsError, summary, usersMeta, levels, activity, wordQuality, aiProviders, goTab }) {
  const t = insights?.totals || {};
  const today = insights?.today || {};
  const series = insights?.series || [];
  const todayAnswers = (today.known || 0) + (today.unknown || 0);
  const sm = summary?.serverMetrics;
  const errors = summary?.recentErrors?.length || 0;
  const aiLegs = aiProviders?.legs || [];
  const aiBad = aiLegs.filter((l) => l.status === "hata" || l.status === "rate_limit").length;
  const sumSeries = (k) => series.reduce((a, r) => a + (r[k] || 0), 0);
  const rangeAnswers = sumSeries("known") + sumSeries("unknown");

  return (
    <div className="adm-overview">
      <div className="adm-kpis">
        <Kpi icon="users" label="Kayıtlı kullanıcı" value={fmt(usersMeta?.total ?? summary?.userCount)} sub={insights ? `+${fmt(t.newUsers7)} bu hafta · +${fmt(t.newUsers30)} 30 gün` : null} onClick={() => goTab("users")} />
        <Kpi icon="bolt" tone="brand" label="Bugün aktif" value={insights ? fmt(t.activeToday) : "—"} sub={insights ? `7 gün ${fmt(t.active7)} · 30 gün ${fmt(t.active30)}` : null} />
        <Kpi icon="check" tone="ok" label="Bugünkü cevap" value={insights ? fmt(todayAnswers) : "—"} sub={todayAnswers ? `%${Math.round(((today.known || 0) / todayAnswers) * 100)} biliyorum` : "Henüz cevap yok"} />
        <Kpi icon="crown" tone="gold" label="Aktif premium" value={fmt(usersMeta?.premiumActive)} sub={`AI+ ${fmt(usersMeta?.aiPlusEntitled)}`} onClick={() => goTab("users")} />
        <Kpi icon="sparkle" label="AI isteği · 7 gün" value={insights ? fmt(t.ai7) : "—"} sub={aiBad ? `${aiBad} uçta sorun` : "Uçlar sorunsuz"} tone={aiBad ? "warn" : undefined} onClick={() => goTab("system")} />
        <Kpi icon="book" label="Kelime (veritabanı)" value={fmt(summary?.wordCount)} sub={wordQuality ? `Genel başarı %${Math.round((wordQuality.successRate || 0) * 100)}` : null} onClick={() => goTab("words")} />
      </div>

      {insightsError ? (
        <p className="adm-note adm-note--warn"><Icon name="alert" size={16} /> Günlük grafikler yüklenemedi: {insightsError}</p>
      ) : null}

      <div className="adm-range">
        <span>Grafik aralığı</span>
        <div className="adm-seg" role="group" aria-label="Gün aralığı">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" className={insightsDays === d ? "is-on" : ""} aria-pressed={insightsDays === d} onClick={() => onDays(d)}>{d} gün</button>
          ))}
        </div>
      </div>

      <div className="adm-grid-2">
        <Card title="Aktif kullanıcı ve yeni kayıt" icon="users" meta={insights ? `${fmt(sumSeries("signups"))} yeni kayıt` : ""}>
          {series.length ? (
            <Bars rows={series} series={[{ key: "activeUsers", label: "Aktif kullanıcı", color: "var(--wb-primary)" }, { key: "signups", label: "Yeni kayıt", color: "#7aa2f7" }]} />
          ) : <p className="adm-muted">Yükleniyor…</p>}
        </Card>
        <Card title="Çalışılan kelime" icon="chart" meta={insights ? `${fmt(rangeAnswers)} cevap · %${rangeAnswers ? Math.round((sumSeries("known") / rangeAnswers) * 100) : 0} doğru` : ""}>
          {series.length ? (
            <Bars rows={series} series={[{ key: "known", label: "Biliyorum", color: "var(--wb-success)" }, { key: "unknown", label: "Bilmiyorum", color: "#7aa2f7" }]} />
          ) : <p className="adm-muted">Yükleniyor…</p>}
        </Card>
      </div>

      <div className="adm-grid-3">
        <Card title="En çok çalışanlar · 7 gün" icon="trophy">
          {insights?.topLearners?.length ? (
            <ol className="adm-rank">
              {insights.topLearners.map((u, i) => (
                <li key={u.username}>
                  <span className="adm-rank-n">{i + 1}</span>
                  <a href={`/profile/${encodeURIComponent(u.username)}`} target="_blank" rel="noreferrer" className="adm-rank-name">
                    <strong>{u.nickname || u.username}</strong>
                    <small>@{u.username} · seri {fmt(u.streak)}</small>
                  </a>
                  <span className="adm-rank-val">{fmt(u.answers)}<small> cevap</small></span>
                </li>
              ))}
            </ol>
          ) : <p className="adm-muted">Son 7 günde giriş yapmış kullanıcı cevabı yok.</p>}
        </Card>

        <Card title="Modüllere göre cevap" icon="grid">
          <Meter items={(insights?.modules || []).map((m) => ({ label: MODULE_LABELS[m.module] || m.module, value: m.answers, sub: m.answers ? `%${Math.round((m.known / m.answers) * 100)}` : "" }))} />
          <h4 className="adm-sub-h">AI kullanım modları</h4>
          <Meter color="#b48cf2" items={(insights?.aiModes || []).map((m) => ({ label: m.mode, value: m.count }))} empty="Bu aralıkta AI isteği yok." />
        </Card>

        <Card title="Kullanıcı yapısı" icon="user">
          <Meter
            color="#7aa2f7"
            items={[
              { label: "Doğrulanmış e-posta", value: usersMeta?.verified },
              { label: "E-postası olan", value: usersMeta?.withEmail },
              { label: "Google ile bağlı", value: usersMeta?.googleLinked },
              { label: "Şifreli hesap", value: usersMeta?.withPassword },
              ...Object.entries(insights?.roles || {}).map(([r, c]) => ({ label: ROLE_LABELS[r] || r, value: c })),
            ].filter((x) => x.value != null)}
          />
          <h4 className="adm-sub-h">Seri dağılımı</h4>
          <Meter color="var(--wb-primary)" items={(activity?.streakBuckets || []).map((b) => ({ label: `${b.streak}+ gün`, value: b.count }))} />
        </Card>
      </div>

      <div className="adm-grid-2">
        <Card title="Kelime veritabanı" icon="layers" action={<button type="button" className="adm-link" onClick={() => goTab("words")}>Kelimeleri yönet <Icon name="chevronRight" size={14} /></button>}>
          <Meter color="var(--wb-success)" items={(levels?.items || []).map((l) => ({ label: l.level, value: l.count }))} />
          {wordQuality?.hardest?.length ? (
            <>
              <h4 className="adm-sub-h">En zor kelimeler (bilinmeme oranı)</h4>
              <div className="adm-tags">
                {wordQuality.hardest.slice(0, 12).map((w) => (
                  <span key={w.termNorm || w.term} className="adm-tag" title={`${w.unknownCount} bilinmiyor / ${w.knownCount} biliyor`}>
                    {w.term} <b>%{Math.round((w.unknownRatio || 0) * 100)}</b>
                  </span>
                ))}
              </div>
            </>
          ) : null}
        </Card>

        <Card title="Sistem durumu" icon="shield" action={<button type="button" className="adm-link" onClick={() => goTab("system")}>Ayrıntılar <Icon name="chevronRight" size={14} /></button>}>
          <ul className="adm-health">
            <li><span>Çalışma süresi</span><strong>{summary ? formatUptime(summary.uptimeSec) : "—"}</strong></li>
            <li><span>Bellek (RSS)</span><strong>{sm ? `${fmt(sm.rssMb)} MB` : "—"}</strong></li>
            <li><span>Sistem RAM</span><strong>{sm ? `%${sm.systemUsedMemPercent}` : "—"}</strong></li>
            <li><span>İşlemci</span><strong>{sm?.processCpuPercent != null ? `%${sm.processCpuPercent}` : "—"}</strong></li>
            <li><span>Canlı bağlantı</span><strong>{sm ? fmt(sm.socketConnections) : "—"}</strong></li>
            <li className={errors ? "is-warn" : "is-ok"}><span>Son hatalar</span><strong>{errors ? `${errors} kayıt` : "Yok"}</strong></li>
            {aiLegs.map((l) => (
              <li key={l.id} className={l.status === "ok" ? "is-ok" : l.status === "idle" || !l.status ? "" : "is-warn"}>
                <span>AI · {l.id}</span>
                <strong>{l.status === "ok" ? "Çalışıyor" : l.status === "rate_limit" ? "Hız limiti" : l.status === "hata" ? "Hata" : "Trafik yok"}</strong>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
