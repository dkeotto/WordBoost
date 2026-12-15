import { useMemo } from "react";
import Icon from "../Icon";
import { lastSevenDays } from "./homeData";

/** Günlük hedef halkası ve son 7 günün çalışma noktaları. */
export default function DailyGoalCard({ practiceHistory, goal, streak, onOpenDashboard }) {
  const days = useMemo(() => lastSevenDays(practiceHistory), [practiceHistory]);
  const today = days[6]?.studied || 0;
  const pct = Math.min(100, Math.round((today / goal) * 100));
  const done = today >= goal;
  const left = Math.max(0, goal - today);

  return (
    <section className="home-card goal-card" aria-label="Günlük hedef">
      <div
        className="goal-ring"
        style={{ "--pct": `${pct}%` }}
        role="img"
        aria-label={`Bugün ${today} / ${goal} kelime`}
      >
        <span>{done ? <Icon name="check" size={22} /> : `${today}/${goal}`}</span>
      </div>
      <div className="goal-body">
        <h3>{done ? "Bugünkü hedef tamam" : "Günlük hedef"}</h3>
        <p>
          {done
            ? "Harika gidiyorsun, istersen devam et."
            : today === 0
              ? `Bugün ${goal} kelimeyle başla.`
              : `${left} kelime kaldı.`}
          {streak > 0 ? ` · ${streak} gün seri` : ""}
        </p>
        <div className="goal-week" aria-label="Son 7 gün">
          {days.map((d, i) => (
            <i
              key={d.key}
              className={`${d.studied > 0 ? "is-on" : ""} ${i === 6 ? "is-today" : ""}`}
              title={`${d.label}: ${d.studied} kelime`}
            >
              {d.label}
            </i>
          ))}
        </div>
      </div>
      {onOpenDashboard ? (
        <button type="button" className="goal-link" onClick={onOpenDashboard} aria-label="İlerleme paneline git" title="Panel">
          <Icon name="chevronRight" size={16} />
        </button>
      ) : null}
    </section>
  );
}
