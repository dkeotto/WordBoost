import { useEffect, useMemo, useState } from "react";
import Icon from "../Icon";
import { apiUrl } from "../../utils/apiUrl";
import { readResponseJson } from "../../utils/httpJson";
import { pathForView } from "../../seo/routes";
import { SecHeader, Chips, SearchField, EmptyState } from "./SecParts";
import { nf } from "./secUtils";
import "./sections.css";

const isImage = (src) => typeof src === "string" && /^(https?:|data:image\/)/.test(src);

function Avatar({ u, size = 40 }) {
  const [failed, setFailed] = useState(null);
  const name = (u.nickname || u.username || "?").trim();
  if (isImage(u.avatar) && failed !== u.avatar) {
    return <img className="sec-avatar" style={{ width: size, height: size }} src={u.avatar} alt="" loading="lazy" onError={() => setFailed(u.avatar)} />;
  }
  return (
    <span className="sec-avatar sec-avatar--initial" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {name.charAt(0).toLocaleUpperCase("tr-TR") || "?"}
    </span>
  );
}

const displayName = (u) => (u.nickname && u.nickname.trim()) || u.username;

export default function LeaderboardView({ user, onOpenProfile }) {
  const [leaders, setLeaders] = useState(null);
  const [failed, setFailed] = useState(false);
  const [sortBy, setSortBy] = useState("streak");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState({ q: "", items: [] });

  useEffect(() => {
    let alive = true;
    fetch(apiUrl("/api/leaderboard"))
      .then(async (res) => {
        const data = await readResponseJson(res);
        if (!res.ok) throw new Error("leaderboard");
        return Array.isArray(data) ? data : [];
      })
      .then((data) => alive && setLeaders(data))
      .catch(() => {
        if (!alive) return;
        setLeaders([]);
        setFailed(true);
      });
    return () => { alive = false; };
  }, []);

  // Arama: yazmayı bitirince (300 ms) sorgula
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) return undefined;
    let alive = true;
    const t = setTimeout(() => {
      fetch(`${apiUrl("/api/users/search")}?q=${encodeURIComponent(q)}`)
        .then((res) => readResponseJson(res))
        .then((data) => alive && setResults({ q, items: Array.isArray(data) ? data : [] }))
        .catch(() => alive && setResults({ q, items: [] }));
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [query]);

  const ranked = useMemo(() => {
    const list = (leaders || []).filter((u) => u && typeof u.username === "string" && u.username.trim());
    const key = sortBy === "known" ? (u) => u.stats?.known || 0 : (u) => u.streak || 0;
    const other = sortBy === "known" ? (u) => u.streak || 0 : (u) => u.stats?.known || 0;
    return [...list].sort((a, b) => key(b) - key(a) || other(b) - other(a));
  }, [leaders, sortBy]);

  const linkProps = (username) => ({
    href: pathForView("public-profile", username),
    onClick: (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      onOpenProfile(username);
    },
  });

  const myIndex = user ? ranked.findIndex((u) => u.username === user.username) : -1;
  const q = query.trim();
  const showResults = q.length >= 3 && results.q === q;
  const podium = ranked.length >= 3 ? ranked.slice(0, 3) : [];
  const rest = podium.length ? ranked.slice(3) : ranked;
  const metric = (u) => (sortBy === "known" ? u.stats?.known || 0 : u.streak || 0);
  const metricLabel = sortBy === "known" ? "kelime" : "gün";

  return (
    <div className="sec-page sec-page--mid">
      <SecHeader
        eyebrow="Topluluk"
        icon="trophy"
        title="Liderlik tablosu"
        sub="Her gün çalışarak serini uzat, bildiğin kelimelerle zirveye çık."
      />

      <div className="sec-toolbar">
        <div className="sec-search-wrap">
          <SearchField value={query} onChange={setQuery} placeholder="Kullanıcı ara (en az 3 harf)" label="Kullanıcı ara" />
          {showResults && (
            <div className="sec-search-results">
              {results.items.length === 0 ? (
                <p className="sec-muted">“{q}” için kullanıcı bulunamadı.</p>
              ) : (
                results.items.slice(0, 8).map((u) => (
                  <a key={u._id || u.username} className="sec-search-item" {...linkProps(u.username)}>
                    <Avatar u={u} size={32} />
                    <span className="sec-lb-name">
                      <strong>{displayName(u)}</strong>
                      <small>@{u.username}</small>
                    </span>
                    {u.isPremium ? <span className="sec-pro">PRO</span> : null}
                    <Icon name="chevronRight" size={16} />
                  </a>
                ))
              )}
            </div>
          )}
        </div>
        <Chips
          options={[
            { value: "streak", label: "Seri", icon: "flame" },
            { value: "known", label: "Bilinen kelime", icon: "check" },
          ]}
          value={sortBy}
          onChange={setSortBy}
          label="Sıralama"
        />
      </div>

      {leaders === null ? (
        <div className="sec-lb" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="sec-lb-row sec-skeleton" />)}
        </div>
      ) : ranked.length === 0 ? (
        <EmptyState
          icon="trophy"
          title={failed ? "Liste şu an yüklenemedi" : "Liste henüz boş"}
          text={failed ? "Biraz sonra tekrar dene." : "İlk sırayı almak için bugün çalışmaya başla."}
        />
      ) : (
        <>
          {user && (
            <div className={`sec-me${myIndex >= 0 ? "" : " is-out"}`}>
              <Icon name={myIndex >= 0 ? "trophy" : "flame"} size={18} />
              {myIndex >= 0 ? (
                <span>Sıran: <b>#{myIndex + 1}</b> · {metric(ranked[myIndex])} {metricLabel}</span>
              ) : (
                <span>Henüz listede değilsin. Her gün biraz çalışarak serini başlat.</span>
              )}
            </div>
          )}

          {podium.length > 0 && (
            <ol className="sec-podium">
              {[podium[1], podium[0], podium[2]].map((u) => {
                const place = ranked.indexOf(u) + 1;
                return (
                  <li key={u.username} className={`sec-podium-item sec-podium-item--${place}${user?.username === u.username ? " is-me" : ""}`}>
                    <a {...linkProps(u.username)} aria-label={`${place}. ${displayName(u)} profilini aç`}>
                      <span className="sec-podium-place">{place}</span>
                      <Avatar u={u} size={place === 1 ? 64 : 52} />
                      <strong>{displayName(u)}</strong>
                      <span className="sec-podium-metric">
                        <Icon name={sortBy === "known" ? "check" : "flame"} size={15} /> {nf.format(metric(u))} {metricLabel}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
          )}

          <ol className="sec-lb" start={podium.length + 1}>
            {rest.map((u, i) => {
              const place = podium.length + i + 1;
              return (
                <li key={u._id || u.username}>
                  <a className={`sec-lb-row${user?.username === u.username ? " is-me" : ""}`} {...linkProps(u.username)} aria-label={`${place}. ${displayName(u)} profilini aç`}>
                    <span className="sec-lb-rank">{place}</span>
                    <Avatar u={u} />
                    <span className="sec-lb-name">
                      <strong>{displayName(u)}{u.isPremium ? <span className="sec-pro">PRO</span> : null}</strong>
                      <small>@{u.username}</small>
                    </span>
                    <span className={`sec-lb-val${sortBy === "streak" ? " is-main" : ""}`} title="Seri (gün)">
                      <Icon name="flame" size={15} /> {nf.format(u.streak || 0)}
                    </span>
                    <span className={`sec-lb-val${sortBy === "known" ? " is-main" : ""}`} title="Bilinen kelime">
                      <Icon name="check" size={15} /> {nf.format(u.stats?.known || 0)}
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
