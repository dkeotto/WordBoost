import React, { useEffect, useMemo, useState } from "react";
import { readResponseJson } from "../utils/httpJson";
import { apiUrl } from "../utils/apiUrl";
import Icon from "./Icon";
import { SecHeader } from "./sections/SecParts";
import "./sections/sections.css";
import "./sections/screens.css";

export default function ClassroomView({ user, setCurrentView, startCustomPractice }) {
  const token = user?.token || "";
  const role = user?.role || "student";
  const isTeacher = role === "teacher" || role === "admin";
  const isStudent = role === "student";

  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  // Teacher state
  const [className, setClassName] = useState("");
  const [teacherClasses, setTeacherClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [, setClassStudents] = useState([]);
  const [csvText, setCsvText] = useState("");
  const [newAccounts, setNewAccounts] = useState([]); // geçici şifreler yalnızca bir kez gösterilir
  const [analytics, setAnalytics] = useState(null);

  // Student state
  const [joinCode, setJoinCode] = useState("");
  const [myClasses, setMyClasses] = useState([]);

  // Social & Leaderboard state
  const [announcements, setAnnouncements] = useState([]);
  const [newAnnouncement, setNewAnnouncement] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);

  // Activity & Analytics
  const [failedWords, setFailedWords] = useState([]);
  const [activityFeed, setActivityFeed] = useState([]);

  // Custom Decks
  const [customDecks, setCustomDecks] = useState([]);
  const [deckForm, setDeckForm] = useState({ name: "", terms: "" });

  // Assignment state
  const [assignments, setAssignments] = useState([]);
  const [assignmentForm, setAssignmentForm] = useState({ title: "", taskType: "general_practice", targetCount: 50, rewardXp: 50, customDeckId: "", dueDate: "" });

  const headers = useMemo(
    () => ({
      "Content-Type": "application/json",
      Authorization: token,
    }),
    [token]
  );

  const loadTeacherClasses = async () => {
    if (!isTeacher || !token) return;
    const res = await fetch(apiUrl("/api/classes"), { headers });
    const data = await readResponseJson(res);
    if (!res.ok) throw new Error(data.error || "Sınıflar yüklenemedi");
    setTeacherClasses(data.items || []);
    if (!selectedClassId && data.items?.[0]?._id) setSelectedClassId(String(data.items[0]._id));
  };

  const loadStudents = async (classId) => {
    if (!isTeacher || !token || !classId) return;
    const res = await fetch(apiUrl(`/api/classes/${classId}/students`), { headers });
    const data = await readResponseJson(res);
    if (!res.ok) throw new Error(data.error || "Öğrenciler yüklenemedi");
    setClassStudents(data.items || []);
  };

  const loadAnalytics = async (classId) => {
    if (!isTeacher || !token || !classId) return;
    const res = await fetch(apiUrl(`/api/classes/${classId}/analytics?days=14`), { headers });
    const data = await readResponseJson(res);
    if (!res.ok) throw new Error(data.error || "Analiz yüklenemedi");
    setAnalytics(data);
  };

  const loadMyClasses = async () => {
    if (!isStudent || !token) return;
    const res = await fetch(apiUrl("/api/classes/me"), { headers });
    const data = await readResponseJson(res);
    if (!res.ok) throw new Error(data.error || "Sınıflarım yüklenemedi");
    setMyClasses(data.items || []);

    let allAssig = [];
    let allAnn = [];
    for (const cls of (data.items || [])) {
       try {
         const aRes = await fetch(apiUrl(`/api/classes/${cls.id}/assignments`), { headers });
         const aData = await readResponseJson(aRes);
         if (aRes.ok && aData.items) {
            allAssig = [...allAssig, ...aData.items.map(x => ({ ...x, className: cls.name }))];
         }
         
         const annRes = await fetch(apiUrl(`/api/classes/${cls.id}/announcements`), { headers });
         const annData = await readResponseJson(annRes);
         if (annRes.ok && annData.items) {
            allAnn = [...allAnn, ...annData.items.map(x => ({ ...x, className: cls.name }))];
         }
       } catch (err) { console.error(err); }
    }
    setAssignments(allAssig);
    setAnnouncements(allAnn.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)));
  };

  useEffect(() => {
    setErr("");
    setMsg("");
    setTeacherClasses([]);
    setMyClasses([]);
    setAssignments([]);
    setAnnouncements([]);
    setLeaderboard([]);
    setSelectedClassId("");
    setClassStudents([]);
    if (!token) return;
    setLoading(true);
    Promise.resolve()
      .then(async () => {
        if (isTeacher) await loadTeacherClasses();
        if (isStudent) await loadMyClasses();
      })
      .catch((e) => setErr(e.message || "Yükleme hatası"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, role]);

  const loadAssignments = async (classId) => {
    if (!token || !classId) return;
    const res = await fetch(apiUrl(`/api/classes/${classId}/assignments`), { headers });
    const data = await readResponseJson(res);
    if (!res.ok) throw new Error(data.error || "Ödevler yüklenemedi");
    setAssignments(data.items || []);
  };

  const loadLeaderboard = async (classId) => {
    if (!token || !classId) return;
    const res = await fetch(apiUrl(`/api/classes/${classId}/leaderboard`), { headers });
    const data = await readResponseJson(res);
    setLeaderboard(data.items || []);
  };

  const loadAnnouncements = async (classId) => {
    if (!token || !classId) return;
    const res = await fetch(apiUrl(`/api/classes/${classId}/announcements`), { headers });
    const data = await readResponseJson(res);
    setAnnouncements(data.items || []);
  };

  const loadFailedWords = async (classId) => {
    if (!token || !classId || !isTeacher) return;
    const res = await fetch(apiUrl(`/api/classes/${classId}/analytics/failed-words`), { headers });
    const data = await readResponseJson(res);
    if (res.ok) setFailedWords(data.items || []);
  };

  const loadActivityFeed = async (classId) => {
    if (!token || !classId) return;
    const res = await fetch(apiUrl(`/api/classes/${classId}/activity-feed`), { headers });
    const data = await readResponseJson(res);
    if (res.ok) setActivityFeed(data.items || []);
  };

  const loadCustomDecks = async (classId) => {
    if (!token || !classId) return;
    const res = await fetch(apiUrl(`/api/classes/${classId}/custom-decks`), { headers });
    const data = await readResponseJson(res);
    if (res.ok) setCustomDecks(data.items || []);
  };

  useEffect(() => {
    if (!selectedClassId) return;
    setLoading(true);
    Promise.all([
      loadStudents(selectedClassId), 
      loadAnalytics(selectedClassId), 
      loadAssignments(selectedClassId),
      loadLeaderboard(selectedClassId),
      loadAnnouncements(selectedClassId),
      loadFailedWords(selectedClassId),
      loadActivityFeed(selectedClassId),
      loadCustomDecks(selectedClassId)
    ])
      .catch((e) => setErr(e.message || "Yükleme hatası"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClassId]);

  const createAssignment = async () => {
    if (!selectedClassId) return;
    if (!assignmentForm.title || !assignmentForm.dueDate) {
      setErr("Başlık ve tarih zorunludur"); return;
    }
    setLoading(true); setErr(""); setMsg("");
    try {
      const res = await fetch(apiUrl(`/api/classes/${selectedClassId}/assignments`), {
        method: "POST", headers, body: JSON.stringify(assignmentForm),
      });
      const data = await readResponseJson(res);
      if (!res.ok) throw new Error(data.error || "Ödev oluşturulamadı");
      setMsg("Ödev başarıyla verildi!");
      setAssignmentForm({ title: "", taskType: "general_practice", targetCount: 50, rewardXp: 50, dueDate: "" });
      await loadAssignments(selectedClassId);
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  };
  
  const deleteAssignment = async (id) => {
    if (!window.confirm("Görevi silmek istediğine emin misin?")) return;
    setLoading(true); setErr(""); setMsg("");
    try {
      const res = await fetch(apiUrl(`/api/classes/${selectedClassId}/assignments/${id}`), { method: "DELETE", headers });
      if (!res.ok) throw new Error("Silinemedi");
      setMsg("Görev silindi.");
      await loadAssignments(selectedClassId);
    } catch (e) { setErr(e.message || "Hata"); }
    finally { setLoading(false); }
  };

  const createAnnouncement = async () => {
    if (!selectedClassId || !newAnnouncement.trim()) return;
    setLoading(true); setErr(""); setMsg("");
    try {
      const res = await fetch(apiUrl(`/api/classes/${selectedClassId}/announcements`), {
        method: "POST", headers, body: JSON.stringify({ content: newAnnouncement })
      });
      const data = await readResponseJson(res);
      if (!res.ok) throw new Error(data.error || "Duyuru paylaşılamadı");
      setMsg("Duyuru başarıyla panoya asıldı!");
      setNewAnnouncement("");
      await loadAnnouncements(selectedClassId);
    } catch(e) { setErr(e.message); } finally { setLoading(false); }
  };
  
  const deleteAnnouncement = async (id) => {
    if (!window.confirm("Duyuruyu silmek istediğine emin misin?")) return;
    setLoading(true); setErr(""); setMsg("");
    try {
       const res = await fetch(apiUrl(`/api/classes/${selectedClassId}/announcements/${id}`), { method: "DELETE", headers });
       if (!res.ok) throw new Error("Silinemedi");
       setMsg("Duyuru silindi.");
       await loadAnnouncements(selectedClassId);
    } catch(e) { setErr(e.message); } finally { setLoading(false); }
  };

  const createCustomDeck = async () => {
    if (!selectedClassId || !deckForm.name || !deckForm.terms) return;
    setLoading(true); setErr(""); setMsg("");
    try {
      const termsArray = deckForm.terms.split(',').map(t => t.trim()).filter(Boolean);
      const res = await fetch(apiUrl(`/api/classes/${selectedClassId}/custom-decks`), {
        method: "POST", headers, body: JSON.stringify({ name: deckForm.name, terms: termsArray })
      });
      const data = await readResponseJson(res);
      if (!res.ok) throw new Error(data.error || "Deste oluşturulamadı");
      setMsg("Deste başarıyla kaydedildi!");
      setDeckForm({ name: "", terms: "" });
      await loadCustomDecks(selectedClassId);
    } catch(e) { setErr(e.message); } finally { setLoading(false); }
  };

  const deleteCustomDeck = async (id) => {
    if (!window.confirm("Bu desteyi silmek istediğinize emin misiniz?")) return;
    setLoading(true); setErr(""); setMsg("");
    try {
       const res = await fetch(apiUrl(`/api/classes/${selectedClassId}/custom-decks/${id}`), { method: "DELETE", headers });
       if (!res.ok) throw new Error("Silinemedi");
       setMsg("Deste silindi.");
       await loadCustomDecks(selectedClassId);
    } catch(e) { setErr(e.message); } finally { setLoading(false); }
  };

  const deleteClass = async () => {
    if (!selectedClassId) return;
    const cls = (teacherClasses || []).find(c => String(c._id) === String(selectedClassId));
    if (!window.confirm(`"${cls?.name}" sınıfını ve içindeki TÜM verileri (ödevler, üyelikler) silmek istediğine emin misin? Bu işlem geri alınamaz.`)) return;
    
    setLoading(true); setErr(""); setMsg("");
    try {
      const res = await fetch(apiUrl(`/api/classes/${selectedClassId}`), { method: "DELETE", headers });
      const data = await readResponseJson(res);
      if (!res.ok) throw new Error(data.error || "Sınıf silinemedi");
      setMsg("Sınıf başarıyla silindi.");
      setSelectedClassId("");
      await loadTeacherClasses();
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  };

  const createClass = async () => {
    if (!className.trim()) return;
    setLoading(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch(apiUrl("/api/classes"), {
        method: "POST",
        headers,
        body: JSON.stringify({ name: className.trim() }),
      });
      const data = await readResponseJson(res);
      if (!res.ok) throw new Error(data.error || "Sınıf oluşturulamadı");
      setMsg(`Sınıf oluşturuldu: ${data.classroom?.name} (Kod: ${data.classroom?.code})`);
      setClassName("");
      await loadTeacherClasses();
    } catch (e) {
      setErr(e.message || "Hata");
    } finally {
      setLoading(false);
    }
  };

  const importCsv = async () => {
    if (!selectedClassId) return;
    if (!csvText.trim()) return;
    setLoading(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch(apiUrl(`/api/classes/${selectedClassId}/import-csv`), {
        method: "POST",
        headers,
        body: JSON.stringify({ csv: csvText }),
      });
      const data = await readResponseJson(res);
      if (!res.ok) throw new Error(data.error || "CSV içe aktarma başarısız");
      const createdN = data.created?.length || 0;
      const existedN = data.existed?.length || 0;
      const failN = data.failures?.length || 0;
      setMsg(`CSV işlendi. Yeni: ${createdN}, Var olan: ${existedN}, Hata: ${failN}`);
      setNewAccounts(data.created || []);
      setCsvText("");
      await loadStudents(selectedClassId);
      await loadAnalytics(selectedClassId);
    } catch (e) {
      setErr(e.message || "Hata");
    } finally {
      setLoading(false);
    }
  };

  const joinClass = async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    setLoading(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch(apiUrl("/api/classes/join"), {
        method: "POST",
        headers,
        body: JSON.stringify({ code }),
      });
      const data = await readResponseJson(res);
      if (!res.ok) throw new Error(data.error || "Katılım başarısız");
      setMsg(`Sınıfa katıldın: ${data.classroom?.name} (Kod: ${data.classroom?.code})`);
      setJoinCode("");
      await loadMyClasses();
    } catch (e) {
      setErr(e.message || "Hata");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="sec-page sec-page--narrow cls-page">
        <SecHeader eyebrow="Sınıf" icon="school" title="Sınıf" sub="Öğretmenler sınıf açar ve ödev verir; öğrenciler kodla katılır." />
        <div className="sec-empty">
          <span className="sec-empty-icon"><Icon name="login" size={22} /></span>
          <h3>Sınıfı kullanmak için giriş yap</h3>
          <p>Giriş yaptıktan sonra öğretmeninin verdiği kodla sınıfına katılabilirsin.</p>
        </div>
      </div>
    );
  }

  const selectedClass = teacherClasses.find((c) => String(c._id) === String(selectedClassId)) || null;
  const now = new Date();
  const activeAssignments = assignments.filter((a) => new Date(a.dueDate) > now);
  const fmtDate = (d) => new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  const fmtDateTime = (d) => new Date(d).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const taskLabel = (t) => (t === "speaking_practice" ? "Konuşma pratiği" : "Kelime pratiği");
  const FEED_ICON = { assignment_complete: "target", streak: "flame", leader_board: "trophy", announcement: "info" };
  const needClass = <p className="sec-muted">Önce bir sınıf seç.</p>;

  const startAssignment = (a) => {
    if (a.taskType === "speaking_practice") return setCurrentView("speaking");
    if (a.customDeckId) {
      const deck = (customDecks || []).find((d) => d._id === a.customDeckId);
      if (deck && deck.terms) return startCustomPractice(deck.terms);
    }
    return setCurrentView("practice");
  };

  return (
    <div className="sec-page cls-page">
      <SecHeader
        eyebrow="Sınıf"
        icon="school"
        title={isTeacher ? "Öğretmen paneli" : "Sınıfım"}
        sub={isTeacher
          ? "Sınıflarını yönet, ödev ver ve öğrencilerinin nasıl ilerlediğini izle."
          : "Ödevlerin, duyurular ve sınıfların tek yerde."}
      />

      {loading && <p className="sec-muted" role="status">Yükleniyor…</p>}
      {err && <div className="sec-verdict is-bad" role="alert"><p>{err}</p></div>}
      {msg && <div className="sec-verdict is-good" role="status"><p>{msg}</p></div>}

      {isTeacher && (
        <>
          <section className="sec-card cls-classes">
            <div className="cls-classes-list">
              <h2 className="sec-card-title"><Icon name="school" size={17} /> Sınıflarım</h2>
              {teacherClasses.length === 0 ? (
                <p className="sec-muted">Henüz sınıf yok. Sağdan ilk sınıfını oluştur.</p>
              ) : (
                <div className="cls-class-chips" role="group" aria-label="Sınıf seç">
                  {teacherClasses.map((c) => {
                    const on = String(c._id) === String(selectedClassId);
                    return (
                      <button
                        key={String(c._id)}
                        type="button"
                        className={`cls-class-chip${on ? " is-on" : ""}`}
                        aria-pressed={on}
                        onClick={() => setSelectedClassId(String(c._id))}
                      >
                        <strong>{c.name}</strong>
                        <em>Kod {c.code}</em>
                      </button>
                    );
                  })}
                </div>
              )}
              {selectedClass && (
                <button type="button" className="sec-btn sec-btn--ghost sec-btn--small cls-danger" onClick={deleteClass}>
                  <Icon name="x" size={14} /> “{selectedClass.name}” sınıfını sil
                </button>
              )}
            </div>
            <div className="cls-create">
              <label className="cls-field">
                <span className="sec-label">Yeni sınıf</span>
                <input value={className} onChange={(e) => setClassName(e.target.value)} placeholder="Örn: 11-A YDT" />
              </label>
              <button type="button" className="sec-btn sec-btn--primary" onClick={createClass} disabled={loading || !className.trim()}>
                Sınıf oluştur
              </button>
            </div>
          </section>

          <div className="cls-grid">
            <section className="sec-card cls-live">
              <span className="cls-live-icon"><Icon name="bolt" size={22} /></span>
              <div>
                <h2>Canlı sınıf yarışması</h2>
                <p>Akıllı tahtada bir oda aç; öğrencilerin kodla katılsın ve aynı anda yarışın.</p>
              </div>
              <button type="button" className="sec-btn sec-btn--primary" onClick={() => setCurrentView("room-menu")}>
                Oda aç <Icon name="arrowRight" size={16} />
              </button>
            </section>

            <section className="sec-card">
              <h2 className="sec-card-title"><Icon name="info" size={17} /> Duyurular</h2>
              {!selectedClassId ? needClass : (
                <>
                  <div className="cls-compose">
                    <textarea rows={3} value={newAnnouncement} onChange={(e) => setNewAnnouncement(e.target.value)} placeholder="Sınıfına bir duyuru yaz…" />
                    <button type="button" className="sec-btn sec-btn--primary sec-btn--small" onClick={createAnnouncement} disabled={loading || !newAnnouncement.trim()}>
                      Paylaş
                    </button>
                  </div>
                  {announcements.length === 0 ? <p className="sec-muted">Henüz duyuru yok.</p> : (
                    <ul className="cls-list">
                      {announcements.map((ann) => (
                        <li key={String(ann._id)} className="cls-note">
                          <p>{ann.content}</p>
                          <div className="cls-note-foot">
                            <span>{fmtDateTime(ann.createdAt)}</span>
                            <button type="button" className="sec-icon-btn" onClick={() => deleteAnnouncement(ann._id)} aria-label="Duyuruyu sil"><Icon name="x" size={15} /></button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>

            <section className="sec-card">
              <h2 className="sec-card-title"><Icon name="trophy" size={17} /> Sınıf sıralaması</h2>
              {!selectedClassId ? needClass : leaderboard.length === 0 ? <p className="sec-muted">Sınıfta henüz öğrenci yok.</p> : (
                <ol className="cls-rank">
                  {leaderboard.map((s, idx) => (
                    <li key={String(s._id)} className={idx < 3 ? `is-top is-${idx + 1}` : ""}>
                      <span className="cls-rank-no">{idx + 1}</span>
                      {s.avatar && /^https?:|^\//.test(s.avatar)
                        ? <img className="sec-avatar" src={s.avatar} alt="" />
                        : <span className="sec-avatar sec-avatar--initial" aria-hidden="true">{(s.username || "?").charAt(0).toLocaleUpperCase("tr-TR")}</span>}
                      <span className="cls-rank-name">{s.username}</span>
                      <span className="cls-rank-val"><b>{s.stats?.xp || 0}</b> XP</span>
                      <span className="cls-rank-sub">{s.stats?.known || 0} doğru</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="sec-card">
              <h2 className="sec-card-title"><Icon name="alert" size={17} /> En çok zorlanılan kelimeler</h2>
              {!selectedClassId ? needClass : failedWords.length === 0 ? <p className="sec-muted">Henüz yeterli veri yok.</p> : (
                <ul className="cls-hard">
                  {failedWords.map((fw) => {
                    const max = failedWords[0]?.totalUnknown || 1;
                    return (
                      <li key={fw._id}>
                        <span lang="en">{fw._id}</span>
                        <span className="cls-bar"><span style={{ width: `${Math.max(6, Math.round((fw.totalUnknown / max) * 100))}%` }} /></span>
                        <b>{fw.totalUnknown}</b>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <section className="sec-card">
            <h2 className="sec-card-title"><Icon name="target" size={17} /> Ödevler</h2>
            {!selectedClassId ? needClass : (
              <div className="cls-assign">
                <div className="cls-form">
                  <label className="cls-field cls-field--wide">
                    <span className="sec-label">Başlık</span>
                    <input value={assignmentForm.title} onChange={(e) => setAssignmentForm((f) => ({ ...f, title: e.target.value }))} placeholder="Örn: Hafta sonu tekrarı" />
                  </label>
                  <label className="cls-field">
                    <span className="sec-label">Tür</span>
                    <select value={assignmentForm.taskType} onChange={(e) => setAssignmentForm((f) => ({ ...f, taskType: e.target.value }))}>
                      <option value="general_practice">Kelime pratiği</option>
                      <option value="speaking_practice">Konuşma pratiği</option>
                    </select>
                  </label>
                  <label className="cls-field">
                    <span className="sec-label">Kelime destesi</span>
                    <select value={assignmentForm.customDeckId} onChange={(e) => setAssignmentForm((f) => ({ ...f, customDeckId: e.target.value }))}>
                      <option value="">Tüm kelimeler</option>
                      {customDecks.map((d) => <option key={String(d._id)} value={String(d._id)}>{d.name} ({d.terms?.length} kelime)</option>)}
                    </select>
                  </label>
                  <label className="cls-field">
                    <span className="sec-label">Hedef soru</span>
                    <input type="number" min={1} value={assignmentForm.targetCount} onChange={(e) => setAssignmentForm((f) => ({ ...f, targetCount: Number(e.target.value) }))} />
                  </label>
                  <label className="cls-field">
                    <span className="sec-label">Ödül (XP)</span>
                    <input type="number" min={0} value={assignmentForm.rewardXp} onChange={(e) => setAssignmentForm((f) => ({ ...f, rewardXp: Number(e.target.value) }))} />
                  </label>
                  <label className="cls-field">
                    <span className="sec-label">Son teslim</span>
                    <input type="datetime-local" value={assignmentForm.dueDate} onChange={(e) => setAssignmentForm((f) => ({ ...f, dueDate: e.target.value }))} />
                  </label>
                  <button type="button" className="sec-btn sec-btn--primary" onClick={createAssignment} disabled={loading}>Ödevi ver</button>
                </div>

                <div className="cls-assign-list">
                  {assignments.length === 0 ? <p className="sec-muted">Verilmiş ödev yok.</p> : assignments.map((a) => {
                    const list = a.progressList || [];
                    const doneCount = list.filter((p) => p.isCompleted).length;
                    return (
                      <article key={String(a._id)} className="cls-task">
                        <div className="cls-task-head">
                          <div>
                            <strong>{a.title}</strong>
                            <span className="sec-muted">{taskLabel(a.taskType)} · {a.targetCount} soru · {a.rewardXp || 50} XP · teslim {fmtDateTime(a.dueDate)}</span>
                          </div>
                          <button type="button" className="sec-btn sec-btn--ghost sec-btn--small cls-danger" onClick={() => deleteAssignment(a._id)}>İptal et</button>
                        </div>
                        {list.length === 0 ? <p className="sec-muted">Henüz başlayan öğrenci yok.</p> : (
                          <>
                            <span className="sec-label">{doneCount}/{list.length} öğrenci bitirdi</span>
                            <ul className="cls-progress-list">
                              {list.map((p) => {
                                const pct = Math.min(100, Math.round(((p.progress || 0) / (a.targetCount || 1)) * 100));
                                return (
                                  <li key={String(p._id)}>
                                    <span className="cls-rank-name">{p.studentId?.username}</span>
                                    <span className={`cls-bar${p.isCompleted ? " is-done" : ""}`}><span style={{ width: `${pct}%` }} /></span>
                                    <span className="cls-rank-sub">{p.progress}/{a.targetCount}{p.isCompleted ? <Icon name="check" size={13} /> : null}</span>
                                  </li>
                                );
                              })}
                            </ul>
                          </>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <div className="cls-grid">
            <section className="sec-card">
              <h2 className="sec-card-title"><Icon name="layers" size={17} /> Kelime desteleri</h2>
              {!selectedClassId ? needClass : (
                <>
                  <p className="sec-muted">Ödevlerde yalnızca senin seçtiğin kelimeler sorulsun istersen bir deste hazırla.</p>
                  <div className="cls-compose">
                    <input value={deckForm.name} onChange={(e) => setDeckForm((f) => ({ ...f, name: e.target.value }))} placeholder="Deste adı (örn: 5. ünite)" />
                    <textarea value={deckForm.terms} onChange={(e) => setDeckForm((f) => ({ ...f, terms: e.target.value }))} placeholder="abandon, submit, alter, modify…" rows={3} />
                    <button type="button" className="sec-btn sec-btn--primary sec-btn--small" onClick={createCustomDeck} disabled={loading || !deckForm.name || !deckForm.terms}>Desteyi kaydet</button>
                  </div>
                  {customDecks.length > 0 && (
                    <div className="cls-decks">
                      {customDecks.map((d) => (
                        <span key={String(d._id)} className="cls-deck">
                          <span>{d.name} <em>{d.terms?.length}</em></span>
                          <button type="button" onClick={() => deleteCustomDeck(d._id)} aria-label={`${d.name} destesini sil`}><Icon name="x" size={13} /></button>
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>

            <section className="sec-card">
              <h2 className="sec-card-title"><Icon name="users" size={17} /> Öğrenci ekle</h2>
              {!selectedClassId ? needClass : (
                <>
                  <p className="sec-muted">Her satıra bir öğrenci: <code>e-posta,kullanıcı adı</code> ya da yalnızca <code>e-posta</code>.</p>
                  <div className="cls-compose">
                    <textarea value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder={"ali@example.com,ali11\nayse@example.com"} rows={5} />
                    <button type="button" className="sec-btn sec-btn--primary sec-btn--small" onClick={importCsv} disabled={loading || !csvText.trim()}>Öğrencileri ekle</button>
                    {newAccounts.length > 0 && (
                      <div className="cls-accounts" role="status">
                        <strong>Yeni hesapların geçici şifreleri</strong>
                        <p>Bu liste yalnızca şimdi görünür. Kopyalayıp öğrencilerine ilet.</p>
                        <textarea
                          readOnly
                          aria-label="Yeni hesapların kullanıcı adı ve geçici şifreleri"
                          rows={Math.min(10, newAccounts.length + 1)}
                          value={newAccounts.map((a) => `${a.username}  ${a.tempPassword}`).join("\n")}
                          onFocus={(e) => e.target.select()}
                        />
                        <button type="button" className="sec-btn sec-btn--small" onClick={() => setNewAccounts([])}>Listeyi kapat</button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </section>

            <section className="sec-card">
              <h2 className="sec-card-title"><Icon name="chart" size={17} /> Son 14 gün</h2>
              {!analytics ? <p className="sec-muted">Henüz analiz yok.</p> : (
                <>
                  <p className="sec-muted">Toplam deneme: <b>{(analytics.daily || []).reduce((s, x) => s + (x.attempts || 0), 0)}</b></p>
                  <div className="cls-table" role="table" aria-label="Günlük etkinlik">
                    <div className="cls-tr is-head" role="row">
                      <span role="columnheader">Gün</span><span role="columnheader">Aktif</span><span role="columnheader">Deneme</span><span role="columnheader">Bildi</span><span role="columnheader">Bilmedi</span>
                    </div>
                    {(analytics.daily || []).slice(-14).map((d) => (
                      <div key={d.day} className="cls-tr" role="row">
                        <span role="cell">{d.day}</span><span role="cell">{d.active ?? 0}</span><span role="cell">{d.attempts ?? 0}</span><span role="cell">{d.known ?? 0}</span><span role="cell">{d.unknown ?? 0}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section className="sec-card">
              <h2 className="sec-card-title"><Icon name="bolt" size={17} /> Sınıf akışı</h2>
              {!selectedClassId ? needClass : activityFeed.length === 0 ? <p className="sec-muted">Henüz etkinlik yok.</p> : (
                <ul className="cls-feed">
                  {activityFeed.map((log) => (
                    <li key={String(log._id)}>
                      <span className="cls-feed-icon"><Icon name={FEED_ICON[log.type] || "check"} size={15} /></span>
                      <div>
                        <strong>{log.studentId ? log.studentId.username : "Öğretmen"}</strong>
                        <p>{log.content}</p>
                        <span className="sec-muted">{new Date(log.createdAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      {isStudent && (
        <>
          <div className="cls-grid">
            <section className="sec-card">
              <h2 className="sec-card-title"><Icon name="link" size={17} /> Sınıfa katıl</h2>
              <p className="sec-muted">Öğretmeninin verdiği kodu yaz.</p>
              <div className="cls-join">
                <input className="room-code-input" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="Örn: A1B2C3" aria-label="Sınıf kodu" />
                <button type="button" className="sec-btn sec-btn--primary" onClick={joinClass} disabled={loading || !joinCode.trim()}>Katıl</button>
              </div>
              {myClasses.length > 0 && (
                <>
                  <span className="sec-label cls-mt">Sınıfların</span>
                  <div className="cls-class-chips">
                    {myClasses.map((c) => (
                      <span key={String(c.id)} className="cls-class-chip is-static"><strong>{c.name}</strong><em>Kod {c.code}</em></span>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section className="sec-card cls-live">
              <span className="cls-live-icon"><Icon name="bolt" size={22} /></span>
              <div>
                <h2>Sınıf yarışması</h2>
                <p>Öğretmenin bir oda açtıysa koduyla katıl ve sınıfınla yarış.</p>
              </div>
              <button type="button" className="sec-btn sec-btn--primary" onClick={() => setCurrentView("room-menu")}>
                Odaya katıl <Icon name="arrowRight" size={16} />
              </button>
            </section>
          </div>

          <section className="sec-card">
            <h2 className="sec-card-title"><Icon name="target" size={17} /> Ödevlerim <em className="room-count">{activeAssignments.length}</em></h2>
            {activeAssignments.length === 0 ? (
              <p className="sec-muted">Bekleyen ödevin yok. Serbest çalışmaya devam edebilirsin.</p>
            ) : (
              <div className="cls-my-tasks">
                {activeAssignments.map((a) => {
                  const prog = a.progress?.progress || 0;
                  const done = !!a.progress?.isCompleted;
                  const pct = Math.min(100, Math.round((prog / (a.targetCount || 1)) * 100));
                  return (
                    <article key={String(a._id)} className={`cls-task${done ? " is-done" : ""}`}>
                      <div className="cls-task-head">
                        <div>
                          <strong>{a.title}</strong>
                          <span className="sec-muted">{a.className} · {taskLabel(a.taskType)} · teslim {fmtDate(a.dueDate)}</span>
                        </div>
                        <span className="sec-tag">{a.rewardXp ?? 50} XP</span>
                      </div>
                      <div className="cls-task-progress">
                        <span className={`cls-bar${done ? " is-done" : ""}`}><span style={{ width: `${pct}%` }} /></span>
                        <span className="cls-rank-sub">{prog}/{a.targetCount}</span>
                      </div>
                      {done ? (
                        <p className="cls-done"><Icon name="checkCircle" size={16} /> Tamamladın.</p>
                      ) : (
                        <button type="button" className="sec-btn sec-btn--primary sec-btn--block" onClick={() => startAssignment(a)}>
                          {prog > 0 ? "Devam et" : "Başla"} <Icon name="arrowRight" size={16} />
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="sec-card">
            <h2 className="sec-card-title"><Icon name="info" size={17} /> Duyurular</h2>
            {announcements.length === 0 ? (
              <p className="sec-muted">Sınıflarında yeni duyuru yok.</p>
            ) : (
              <ul className="cls-list">
                {announcements.map((ann) => (
                  <li key={String(ann._id)} className="cls-note">
                    <span className="sec-label">{ann.className}{ann.teacherId?.username ? ` · ${ann.teacherId.username}` : ""}</span>
                    <p>{ann.content}</p>
                    <div className="cls-note-foot"><span>{fmtDate(ann.createdAt)}</span></div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {!isTeacher && !isStudent && (
        <div className="sec-empty">
          <span className="sec-empty-icon"><Icon name="school" size={22} /></span>
          <h3>Bu hesap için sınıf ekranı yok</h3>
        </div>
      )}
    </div>
  );
}
