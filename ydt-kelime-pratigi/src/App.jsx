import { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense, Component } from "react";
import LoginModal from "./components/LoginModal";
const AdminPanel = lazy(() => import("./components/AdminPanel"));
import Navbar from "./components/Navbar";
import Flashcard from "./components/Flashcard";
import StatsPanel from "./components/StatsPanel";
import PracticeHome from "./components/home/PracticeHome";
import ConsentBanner from "./components/ConsentBanner";
import PricingModal from "./components/PricingModal";
import StartupScreen from "./components/StartupScreen";

const DashboardView = lazy(() => import("./components/DashboardView"));
const SynonymsView = lazy(() => import("./components/SynonymsView"));
const PhrasalVerbsView = lazy(() => import("./components/PhrasalVerbsView"));
const AiWritingView = lazy(() => import("./components/AiWritingView"));
const AiChatView = lazy(() => import("./components/AiChatView"));
const ClassroomView = lazy(() => import("./components/ClassroomView"));
const PricingPage = lazy(() => import("./components/PricingPage"));
const TermsPage = lazy(() => import("./components/TermsPage"));
const PrivacyPage = lazy(() => import("./components/PrivacyPage"));
const SiteInfoPage = lazy(() => import("./components/SiteInfoPage"));
const DrawRevealGame = lazy(() => import("./components/DrawRevealGame"));
const CollectionView = lazy(() => import("./components/collection/CollectionView"));
const SpeakingView = lazy(() => import("./components/SpeakingView"));
const WordOfTheDayView = lazy(() => import("./components/WordOfTheDayView"));
const ProfileView = lazy(() => import("./components/profile/ProfileView"));
const PublicProfileView = lazy(() => import("./components/profile/PublicProfileView"));
const TestView = lazy(() => import("./components/sections/TestView"));
const MatchingGame = lazy(() => import("./components/sections/MatchingGame"));
const LeaderboardView = lazy(() => import("./components/sections/LeaderboardView"));
const wordLists = () => import("./components/sections/WordLists");
const WORD_VIEWS = new Set([
  "practice", "dashboard", "test", "word-list", "word-of-the-day", "synonyms", "synonyms-list",
  "phrasal-verbs", "phrasal-list", "speaking", "matching-game", "draw-reveal", "favorites", "wrong-words",
]);
const WordListView = lazy(() => wordLists().then((m) => ({ default: m.WordListView })));
const SynonymListView = lazy(() => wordLists().then((m) => ({ default: m.SynonymListView })));
const PhrasalListView = lazy(() => wordLists().then((m) => ({ default: m.PhrasalListView })));
const FavoritesView = lazy(() => wordLists().then((m) => ({ default: m.FavoritesView })));
const WrongWordsView = lazy(() => wordLists().then((m) => ({ default: m.WrongWordsView })));
import AdSlot from "./components/AdSlot";
import { sanitizeWordList } from "./utils/wordQuality";
import { readResponseJson } from "./utils/httpJson";
import { apiUrl } from "./utils/apiUrl";
import { isUserAdFree } from "./utils/premiumDisplay";
import { io } from "socket.io-client";
import { BADGES } from "./constants/badges";
import { playSound } from "./utils/gameUtils";
import { applySeo } from "./seo/applySeo";
import { getAnalytics } from "./utils/analytics";
import { speak } from "./utils/speech";
import { feedbackFor, countToday } from "./utils/answerFeedback";
import { answersToday, lockedAnswer, addToHistory, nextOpenIndex, claimGuestItem } from "./utils/answerLock";
import AnswerLockNote from "./components/AnswerLockNote";
import { readDailyGoal } from "./components/home/homeData";
import { toggleFavoriteIn } from "./utils/favorites";
import { buildRoomDeck, filterByLevel, roomCardIndex } from "./utils/practiceDeck";
import { RoomMenuView, RoomView } from "./components/sections/RoomViews";
import WordsStatusPanel from "./components/sections/WordsStatusPanel";
import { WORDS_CACHE_KEY, isUsableWordList, readWordsCache, retryDelayMs } from "./utils/wordsLoading";
import { pathForView, viewForPath, SITE_INFO_TABS } from "./seo/routes";
import "./App.css";
import "./styles/theme.css";


/** Production’da API Vercel proxy ile aynı origin; Socket.io ise Railway’e doğrudan (VITE_SOCKET_URL). */
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

function readSiteInfoTabFromUrl() {
  if (typeof window === "undefined") return "features";
  const fromPath = viewForPath(window.location.pathname).siteInfoTab;
  if (fromPath) return fromPath;
  // Eski bağlantılar: /bilgi#about gibi
  const h = window.location.hash.replace(/^#/, "").toLowerCase();
  return SITE_INFO_TABS.includes(h) ? h : "features";
}

function readInitialViewFromUrl() {
  if (typeof window === "undefined") return "practice";
  if (window.location.hash.replace("#", "").toLowerCase() === "admin") return "admin";
  return viewForPath(window.location.pathname).view;
}

// BADGE CONSTANTS — ./constants/badges.js

const socket = io(SOCKET_URL, {
  path: "/socket.io/",
  transports: ["websocket", "polling"],
  timeout: 15000,
  reconnectionAttempts: 8,
  reconnectionDelay: 1000,
});

socket.io.on('upgradeError', (err) => {
  console.warn('Socket.IO upgrade error:', err);
});


/**
 * Çalışma ve Test sayfaları için reklam layout'u.
 * PC (≥1024px): sol + sağ sidebar reklamlar
 * Tablet (768-1023px): sağ sidebar + içerik altı
 * Mobil (<768px): içerik altında banner
 */

// --- DIAGNOSTIC HELPERS ---
class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  componentDidCatch(error, info) {
    console.error("WordBoost Critical Crash:", error, info);
    // Auto-refresh for Vite chunk load errors (deploy issues)
    if (error && error.message && (/Failed to fetch dynamically imported module/i.test(error.message) || /Importing a module script failed/i.test(error.message))) {
      const hasReloaded = sessionStorage.getItem('wb_chunk_retry');
      if (!hasReloaded) {
        sessionStorage.setItem('wb_chunk_retry', 'true');
        window.location.reload();
        return;
      }
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "50px", color: "white", background: "black", minHeight: "100vh", textAlign: "center" }}>
          <h1 style={{ color: "#FF9F1C" }}>Ups! Bir hata oluştu.</h1>
          <p>{this.state.error?.message || "Bilinmeyen bir hata."}</p>
          <button onClick={() => window.location.reload()} style={{ padding: "10px 20px", marginTop: "20px" }}>Yenile</button>
          <pre style={{ textAlign: "left", opacity: 0.5, margin: "20px auto", maxWidth: "800px", overflow: "auto" }}>
            {this.state.error?.stack}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

const PageWithAds = ({ children, slotLeft, slotRight, slotBottom, isPremium }) => {
  const adsClient = import.meta.env.VITE_ADSENSE_CLIENT;
  const hasLeft   = Boolean(adsClient && slotLeft);
  const hasRight  = Boolean(adsClient && slotRight);
  const hasBottom = Boolean(adsClient && slotBottom);

  if (isPremium) {
    return (
      <div className="page-with-ads">
        <div className="pwa-content">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="page-with-ads">
      {/* Sol sidebar — sadece PC'de görünür (CSS ile) */}
      {hasLeft && (
        <aside className="pwa-sidebar pwa-sidebar--left" aria-hidden="true">
          <AdSlot slot={slotLeft} format="vertical" className="ad-slot ad-sidebar-vert" isPremium={isPremium} />
        </aside>
      )}

      {/* Ana içerik */}
      <div className="pwa-content">
        {children}

        {/* Tablet ve mobil alt banner */}
        {hasBottom && (
          <div className="pwa-bottom-ad">
            <AdSlot slot={slotBottom} format="auto" className="ad-slot ad-inline" isPremium={isPremium} />
          </div>
        )}
      </div>

      {/* Sağ sidebar — PC ve tablette görünür (CSS ile) */}
      {hasRight && (
        <aside className="pwa-sidebar pwa-sidebar--right" aria-hidden="true">
          <AdSlot slot={slotRight} format="vertical" className="ad-slot ad-sidebar-vert" isPremium={isPremium} />
        </aside>
      )}
    </div>
  );
};

const PracticeView = ({ 
    isInRoom, stats, users, roomStats, username, 
    currentWordIndex, practiceWords, currentWord, 
    handleAnswer, buttonCooldown, prevWord, nextWord, 
    resetStats, setPracticeLevel, practiceLevel,
    isFlipped, flipCard, showHint, setShowHint, showExample, setShowExample, 
    feedback, feedbackMessage, favorites, toggleFavorite, speakWord,
    isHost, isAutoAdvance, setIsAutoAdvance, locked
  }) => (
    <div className="practice">
      {isHost && isInRoom && (
         <div className="host-controls" style={{ marginBottom: "15px", padding: "10px", background: "rgba(255,255,255,0.05)", borderRadius: "12px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.9rem", fontWeight: "bold" }}>Tahta Kontrolü:</span>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
               <input type="checkbox" checked={isAutoAdvance} onChange={e => setIsAutoAdvance(e.target.checked)} />
               <span style={{ fontSize: "0.85rem" }}>Otomatik İlerlet (15sn)</span>
            </label>
            <button onClick={nextWord} style={{ padding: "5px 12px", fontSize: "0.8rem", background: "#1cb0f6" }}>Manuel Sonraki</button>
         </div>
      )}
      <h2>{isInRoom ? '👥 Yarış Modu' : 'Tek Kişilik Kelime Çalışması'}</h2>
      
      <StatsPanel stats={stats} resetStats={resetStats} canChangeLevel={!isInRoom || isHost} practiceLevel={practiceLevel} setPracticeLevel={setPracticeLevel} />
      
      {isInRoom && (
        <div className="room-stats">
          <h3>🏆 Canlı Skor ({users.length} oyuncu)</h3>
          <div className="competitors">
            {Object.entries(roomStats).length === 0 ? (
              <p style={{color: 'rgba(255,255,255,0.5)'}}>Henüz skor yok...</p>
            ) : (
              Object.entries(roomStats)
                .sort(([,a], [,b]) => (b.known || 0) - (a.known || 0))
                .map(([name, userStats], index) => (
                  <div key={name} className={`competitor ${name === username ? 'me' : ''}`}>
                    <span className="rank">#{index + 1}</span>
                    <span className="name">{name} {name === username ? '(Sen)' : ''}</span>
                    <span className="score">✓ {userStats.known || 0}</span>
                  </div>
                ))
            )}
          </div>
        </div>
      )}
      
      <div className="progress">
        Kelime {currentWordIndex + 1} / {practiceWords.length}
      </div>

      {practiceWords.length > 0 && currentWord && (
        <Flashcard 
          word={currentWord}
          isFlipped={isFlipped}
          flipCard={flipCard}
          showHint={showHint}
          setShowHint={setShowHint}
          showExample={showExample}
          setShowExample={setShowExample}
          feedback={feedback}
          feedbackMessage={feedbackMessage}
          favorites={favorites}
          toggleFavorite={toggleFavorite}
          speakWord={speakWord}
        />
      )}
      
      {practiceWords.length === 0 && (
        <div className="empty-state">
          Bu seviyede kelime bulunamadı.
        </div>
      )}

      <div className="controls">
        <div className="answer-buttons">
          <button className="btn-unknown" onClick={() => handleAnswer(false)} disabled={buttonCooldown || Boolean(locked)}>✗ Bilmiyorum</button>
          <button className="btn-known" onClick={() => handleAnswer(true)} disabled={buttonCooldown || Boolean(locked)}>✓ Biliyorum</button>
        </div>
        {locked && !feedback && !buttonCooldown && <AnswerLockNote known={locked.known} inRoom />}
        <div className="nav-buttons">
          <button className="btn-prev" onClick={prevWord} disabled={currentWordIndex === 0 || buttonCooldown}>← Önceki</button>
          <button className="btn-next" onClick={nextWord} disabled={currentWordIndex === practiceWords.length - 1 || buttonCooldown}>Sonraki →</button>
        </div>
      </div>
    </div>
);

function App() {
  // 1. STATE & REFS
  // Kelime listesi seviyesi adresten gelir: /kelimeler/c1 → C1
  const [selectedLevel, setSelectedLevel] = useState(() => viewForPath(window.location.pathname).wordLevel || "ALL");
  const [practiceLevel, setPracticeLevel] = useState("ALL");
  const [currentFavTab, setCurrentFavTab] = useState('words');
  const [testSource, setTestSource] = useState('all');
  const [customDeckWords, setCustomDeckWords] = useState(null);
  // Özel destenin ve odanın başladığı an: daha önce cevaplanan kelime orada bir kez daha cevaplanabilir
  const [deckStartedAt, setDeckStartedAt] = useState(0);
  const [roomStartedAt, setRoomStartedAt] = useState(0);
  const [isAutoAdvance, setIsAutoAdvance] = useState(false);
  const [words, setWords] = useState([]);
  const [user, setUser] = useState(null);
  const [currentView, setCurrentView] = useState(() => readInitialViewFromUrl());
  const [siteInfoTab, setSiteInfoTab] = useState(() =>
    readInitialViewFromUrl() === "site-info" ? readSiteInfoTabFromUrl() : "features"
  );
  // Günün Kelimesi: /gunun-kelimesi/<kelime> adresinden gelen kelime (yoksa bugünün kelimesi)
  const [wotdSlug, setWotdSlug] = useState(() => viewForPath(window.location.pathname).wotdSlug || null);
  useEffect(() => { if (currentView !== "word-of-the-day") setWotdSlug(null); }, [currentView]);
  // Profil: /profile/<kullanıcı adı> adresindeki kişi (kendi profilin değilse herkese açık profil)
  const [profileUsername, setProfileUsername] = useState(() => viewForPath(window.location.pathname).profileUsername || null);
  // Adresi belirleyen alt seçim: bilgi sayfasında sekme, kelime listesinde seviye, Günün Kelimesi'nde kelime
  const routeSub =
    currentView === "site-info" ? siteInfoTab
      : currentView === "word-list" ? selectedLevel
        : currentView === "word-of-the-day" ? wotdSlug
          : currentView === "profile" ? user?.username || null
            : currentView === "public-profile" ? profileUsername
              : null;
  useEffect(() => { applySeo(currentView, routeSub); }, [currentView, routeSub]);

  const isSelf = useCallback(
    (name) => !!(user?.username && name && user.username.toLocaleLowerCase("tr-TR") === name.toLocaleLowerCase("tr-TR")),
    [user?.username]
  );
  // Liderlik tablosu / arama: kişinin profil adresine git
  const openProfile = useCallback((name) => {
    if (!name) return;
    if (isSelf(name)) {
      setCurrentView("profile");
      return;
    }
    setProfileUsername(name);
    setCurrentView("public-profile");
  }, [isSelf]);
  // Kendi profil adresini açtıysan düzenlenebilir profilin gösterilir
  useEffect(() => {
    if (currentView === "public-profile" && isSelf(profileUsername)) setCurrentView("profile");
  }, [currentView, profileUsername, isSelf]);
  // Sunucunun bulduğu adın doğru yazımı: /profile/DKEOTTO → /profile/dkeotto (geçmişe yeni kayıt eklemeden)
  const onProfileResolved = useCallback((name) => {
    if (isSelf(name)) {
      setCurrentView("profile");
      return;
    }
    if (!name || name === profileUsername) return;
    const target = pathForView("public-profile", name);
    if (target) window.history.replaceState(window.history.state, "", target + window.location.search);
    setProfileUsername(name);
  }, [isSelf, profileUsername]);

  // Görünüm ↔ adres: her bölümün kendi adresi olur; geri/ileri tuşu ve yenileme çalışır.
  const urlSyncedOnce = useRef(false);
  useEffect(() => {
    const loc = window.location;
    if (loc.pathname.startsWith("/auth/")) return; // Google giriş dönüşü kendi yönlendirmesini yapar
    const target = pathForView(currentView, routeSub);
    if (!target) return; // admin, başka kullanıcının profili: adres değişmez
    if (!urlSyncedOnce.current) {
      // İlk açılış: eski/kısa adresi düzelt, giriş parametrelerini (?token=) koru
      urlSyncedOnce.current = true;
      if (loc.pathname !== target) window.history.replaceState(window.history.state, "", target + loc.search + loc.hash);
      return;
    }
    if (loc.pathname !== target) window.history.pushState({}, "", target);
  }, [currentView, routeSub]);
  // Analytics: adres güncellendikten sonra (yukarıdaki etki) her görünüm bir kez sayılır.
  // Onay yoksa analytics hiçbir şey yüklemez ve göndermez.
  useEffect(() => { getAnalytics()?.pageView(window.location.pathname); }, [currentView, routeSub]);
  const [loadingWords, setLoadingWords] = useState(true);
  // "loading" | "ready" | "error" — liste yokken sayfalar 0 yerine durum paneli gösterir.
  const [wordsStatus, setWordsStatus] = useState("loading");
  const [wordsRetrying, setWordsRetrying] = useState(false);
  const wordsRetryRef = useRef(null);
  const [splashExiting, setSplashExiting] = useState(true);
  const [splashDone, setSplashDone] = useState(true); // Default to true for stability
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const [buttonCooldown, setButtonCooldown] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  // Üst üste "biliyorum" sayısı (geri bildirimde seri göstergesi)
  const [combo, setCombo] = useState(0);
  const [roomCode, setRoomCode] = useState('');
  const [username, setUsername] = useState('');
  const [users, setUsers] = useState([]);
  const [roomStats, setRoomStats] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isInRoom, setIsInRoom] = useState(false);
  const [roomLevel, setRoomLevel] = useState("ALL");
  const [roomCard, setRoomCard] = useState(null); // yöneticinin bulunduğu kart
  const [isHost, setIsHost] = useState(false);
  const [synListLevel, setSynListLevel] = useState("ALL");
  const [phrasalListLevel, setPhrasalListLevel] = useState("ALL");
  const [synListSearch, setSynListSearch] = useState("");
  const [phrasalListSearch, setPhrasalListSearch] = useState("");
  const [showLogin, setShowLogin] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [newBadgeNotification, setNewBadgeNotification] = useState(null);

  const splashStartRef = useRef(Date.now());
  // Sunucudaki ilerleme yüklenmeden eşitleme yapılmaz; yoksa boş veri hesabın üstüne yazılır.
  const syncReadyRef = useRef(false);
  const syncPendingRef = useRef(false);
  const syncPendingSinceRef = useRef(0);

  // 2. STORAGE HELPER - Must be defined BEFORE useState calls that use it
  const loadFromStorage = (key, defaultValue) => {
    try {
      const saved = localStorage.getItem(`ydt_${key}`);
      if (!saved || saved === "null" || saved === "undefined") return defaultValue;
      const parsed = JSON.parse(saved);
      return (parsed === null || parsed === undefined) ? defaultValue : parsed;
    } catch { return defaultValue; }
  };

  const [favorites, setFavorites] = useState(() => {
    try {
      const savedBundle = localStorage.getItem("ydt_favorites_bundle");
      if (savedBundle) {
        const parsed = JSON.parse(savedBundle);
        if (parsed && typeof parsed === 'object') {
          return {
            words: Array.isArray(parsed.words) ? parsed.words : [],
            synonyms: Array.isArray(parsed.synonyms) ? parsed.synonyms : [],
            phrasal: Array.isArray(parsed.phrasal) ? parsed.phrasal : [],
          };
        }
      }
      return { words: [], synonyms: [], phrasal: [] };
    } catch { return { words: [], synonyms: [], phrasal: [] }; }
  });

  const [stats, setStats] = useState(() => loadFromStorage('stats', { studied: 0, known: 0, unknown: 0 }));
  const [wrongWords, setWrongWords] = useState(() => loadFromStorage('wrongWords', []));
  const [practiceHistory, setPracticeHistory] = useState(() => loadFromStorage('practiceHistory', []));
  const [moduleStats, setModuleStats] = useState(() =>
    loadFromStorage("moduleStats", {
      synonyms: { attempted: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0, byLevel: {} },
      phrasal: { attempted: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0, byLevel: {} },
      speaking: { attempted: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0, byLevel: {} },
    })
  );

  // 3. MEMOS & UTILS
  const shuffleArray = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const practiceWords = useMemo(() => {
    // Odada herkes aynı sırayı görür; kişisel seviye ve özel deste odada geçerli değildir.
    if (isInRoom) return buildRoomDeck(words, roomCode, roomLevel);
    if (customDeckWords && customDeckWords.length > 0) return [...customDeckWords].sort(() => Math.random() - 0.5);
    return [...filterByLevel(words, practiceLevel)].sort(() => Math.random() - 0.5);
  }, [words, practiceLevel, customDeckWords, isInRoom, roomCode, roomLevel]);

  const currentWord = practiceWords[currentWordIndex];
  // Cevaplanan kelime kilitlenir: geri dönüp aynı kelimeden yeniden puan alınamaz.
  const todaysAnswers = useMemo(() => answersToday(practiceHistory), [practiceHistory]);
  const lockSince = isInRoom ? roomStartedAt : practiceLevel === "CUSTOM" ? deckStartedAt : 0;
  const locked = currentWord ? lockedAnswer(todaysAnswers, currentWord.term, lockSince) : null;
  const openIndex = locked ? nextOpenIndex(practiceWords, currentWordIndex, todaysAnswers, lockSince) : -1;
  // Kelime listesine dayanan ekranlar, liste gelene kadar 0 yerine durum paneli gösterir.
  const needsWords = words.length === 0 && wordsStatus !== "ready" && !loadingWords && WORD_VIEWS.has(currentView);
  const uniqueWords = useMemo(() => [...new Map(words.map(w => [w.term, w])).values()], [words]);
  const filteredWords = useMemo(() => {
    let res = uniqueWords;
    if (selectedLevel === "YDT") res = res.filter(w => w.ydt === true);
    else if (selectedLevel !== "ALL") res = res.filter(w => w.level === selectedLevel);
    if (searchTerm) {
      const s = searchTerm.toLowerCase();
      res = res.filter(w => w.term.toLowerCase().includes(s) || w.meaning.toLowerCase().includes(s));
    }
    return res.sort((a,b) => a.term.localeCompare(b.term));
  }, [uniqueWords, searchTerm, selectedLevel]);

  // 4. HANDLERS
  const triggerCooldown = (duration = 800) => {
    setButtonCooldown(true);
    setTimeout(() => setButtonCooldown(false), duration);
  };

  const showFeedbackAnim = (type, info) => {
    const fx = info || feedbackFor({ known: type === "correct" });
    setFeedbackMessage(fx.title);
    playSound(fx.milestone ? "milestone" : type);
    setFeedback({ type, id: Date.now(), ...fx });
  };

  const goToWord = (ni) => {
    setCurrentWordIndex(ni);
    setIsFlipped(false); setShowHint(false); setShowExample(false);
    if (isInRoom) socket.emit('change-word', { roomCode, wordIndex: ni, term: practiceWords[ni].term });
  };

  const nextWord = () => {
    if (currentWordIndex < practiceWords.length - 1) goToWord(currentWordIndex + 1);
  };

  // Telaffuz: kullanıcının seçtiği aksan, hız ve cihazdaki en doğal ses (utils/speech)
  const speakWord = (wordObj) => {
    if (wordObj?.term) speak(wordObj.term);
  };

  const handleAnswer = (isKnown) => {
    const answers = answersToday(practiceHistory);
    if (buttonCooldown || !currentWord || lockedAnswer(answers, currentWord.term, lockSince)) return;
    const repeat = Boolean(lockedAnswer(answers, currentWord.term)); // bugünkü puanı zaten sayıldı
    if (isInRoom) {
      socket.emit('update-stats', { roomCode, username, studied: 1, known: isKnown ? 1 : 0, unknown: isKnown ? 0 : 1, term: currentWord.term });
    }

    // Update React local state
    if (!repeat) setStats(prev => ({ ...prev, studied: prev.studied + 1, known: isKnown ? prev.known + 1 : prev.known, unknown: isKnown ? prev.unknown : prev.unknown + 1 }));
    let newWrong = [...wrongWords];
    if (!isKnown && !newWrong.some(w => w.term === currentWord.term)) {
        newWrong = [...newWrong, currentWord];
    } else if (isKnown) {
        newWrong = newWrong.filter(w => w.term !== currentWord.term);
    }
    setWrongWords(newWrong);
    
    const newHistory = addToHistory(practiceHistory, currentWord.term, isKnown);
    setPracticeHistory(newHistory);
    
    // Cevabı say. Geçmiş ve yanlış listesi aşağıdaki toplu eşitlemeyle gider.
    if (user && user.token && !repeat) {
       fetch(apiUrl('/api/stats/update'), {
         method: 'POST',
         headers: { 'Content-Type': 'application/json', 'Authorization': user.token },
         body: JSON.stringify({
           studied: 1,
           known: isKnown ? 1 : 0,
           unknown: isKnown ? 0 : 1,
           wordTerm: currentWord.term
         })
       }).then(readResponseJson).then((data) => {
         // Kelime başka bir cihazda sayılmışsa ekrandaki sayaç sunucuya uyar
         if (data?.counted === false && data.stats) setStats(data.stats);
       }).catch(() => {});
    }

    const nextCombo = repeat ? combo : isKnown ? combo + 1 : 0;
    setCombo(nextCombo);
    const fx = feedbackFor({ known: isKnown, combo: nextCombo, todayCount: countToday(newHistory), goal: readDailyGoal(), repeat });
    showFeedbackAnim(isKnown ? "correct" : "wrong", fx);
    // Kilometre taşlarında kutlama biraz daha uzun kalır
    const hold = fx.milestone ? 1400 : 820;
    triggerCooldown(hold);
    setTimeout(() => {
      const target = isInRoom ? currentWordIndex + 1 : nextOpenIndex(practiceWords, currentWordIndex, answers, lockSince);
      if (target > 0 && target < practiceWords.length) goToWord(target);
      else alert("Tebrikler! Tüm kelimeleri tamamladın.");
    }, hold);
  };

  const enterRoom = (data) => {
    setRoomCode(data.roomCode);
    setUsers(data.users || []);
    setRoomStats(data.stats || {});
    setRoomLevel(data.deck?.level || "ALL");
    setRoomCard(data.deck || null);
    setIsHost(Boolean(data.isHost));
    setRoomStartedAt(Date.now());
    setIsInRoom(true);
    setError('');
    setCurrentView("room");
  };

  const leaveRoom = () => {
    socket.emit('leave-room', { roomCode, username });
    setIsInRoom(false);
    setIsHost(false);
    setIsAutoAdvance(false);
    setRoomCode('');
    setRoomCard(null);
    setUsers([]);
    setRoomStats({});
    setCurrentView('room-menu');
  };

  const createRoom = () => {
    const usernameInput = document.getElementById("username-input");
    const usernameValue = usernameInput ? usernameInput.value.trim() : "";
    if (!usernameValue || !socket.connected) { setError("Ad gerekli veya bağlantı yok"); return; }
    setLoading(true); setUsername(usernameValue);
    socket.emit("create-room", { username: usernameValue, level: practiceLevel }, (data) => {
      setLoading(false);
      if (data?.success) enterRoom(data);
      else setError(data?.error || "Oda oluşturulamadı");
    });
  };

  const joinRoom = () => {
    const usernameInput = document.getElementById("username-input");
    const joinCodeInput = document.getElementById("joincode-input");
    const usernameValue = usernameInput ? usernameInput.value.trim() : "";
    const codeValue = joinCodeInput ? joinCodeInput.value.trim() : "";

    socket.emit("join-room", { roomCode: codeValue, username: usernameValue }, (response) => {
      setLoading(false);

      if (!response || !response.success) {
        setError(response?.error || "Odaya katılınamadı");
        return;
      }

      setUsername(usernameValue);
      enterRoom(response);
    });
  };



  const startCustomPractice = (terms = []) => {
    if (!terms?.length) return;
    if (isInRoom) return alert("Bu desteyi çalışmak için önce odadan çık.");
    const norm = terms.map(t => t.toLowerCase());
    const deck = words.filter(w => norm.includes(w.term.toLowerCase()));
    if (!deck.length) return alert("Kelimeler bulunamadı.");
    setCustomDeckWords(deck);
    setDeckStartedAt(Date.now());
    setPracticeLevel("CUSTOM");
    setCurrentWordIndex(0);
    setCurrentView("practice");
  };

  // Kelimeler nesne, eş anlamlı/phrasal favorileri metin anahtar olarak saklanır
  const toggleFavoriteOf = (type, item) => setFavorites(prev => toggleFavoriteIn(prev, type, item));
  const toggleFavorite = (word) => toggleFavoriteOf('words', word);

  const onLogout = () => {
    localStorage.removeItem('wb_user');
    localStorage.removeItem('ydt_stats');
    localStorage.removeItem('ydt_wrongWords');
    localStorage.removeItem('ydt_practiceHistory');
    localStorage.removeItem('ydt_moduleStats');
    localStorage.removeItem('ydt_scored_items');
    localStorage.removeItem('ydt_favorites_bundle');
    
    syncReadyRef.current = false;
    setUser(null);
    setStats({ studied: 0, known: 0, unknown: 0 });
    setWrongWords([]);
    setPracticeHistory([]);
    setModuleStats({
      synonyms: { attempted: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0, byLevel: {} },
      phrasal: { attempted: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0, byLevel: {} },
      speaking: { attempted: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0, byLevel: {} },
    });
    setFavorites({ words: [], synonyms: [], phrasal: [] });
    
    setCurrentView('practice');
    setShowLogoutConfirm(false);
  };

  const resetMyStats = () => {
    setStats({ studied: 0, known: 0, unknown: 0 });
    setCombo(0);
    if (!user?.token) return;
    fetch(apiUrl('/api/stats/reset'), { method: 'POST', headers: { 'Authorization': user.token } }).catch(() => {});
  };

  /** Oyun cevabı. item: sorunun kimliği; aynı soru günde bir kez sayılır. */
  const trackModuleAnswer = (type, isCorrect, level, item) => {
    if (user && user.token) {
      fetch(apiUrl('/api/stats/update'), {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': user.token
        },
        body: JSON.stringify({
          studied: 1,
          known: isCorrect ? 1 : 0,
          unknown: isCorrect ? 0 : 1,
          module: type,
          level: level,
          item
        })
      }).then(async r => {
        const data = await readResponseJson(r);
        if (data.success) {
          setUser(prev => ({ ...prev, stats: data.stats, streak: data.streak, badges: data.badges }));
          if (data.stats) setStats(data.stats);
          if (data.newBadges && data.newBadges.length > 0) {
            setNewBadgeNotification({ badges: data.newBadges });
          }
        }
      }).catch(err => console.error("Module stats update failed:", err));
      return; // sayaç sunucunun cevabıyla güncellenir
    }
    if (!claimGuestItem(type, item)) return;
    setStats(prev => ({
      studied: prev.studied + 1,
      known: isCorrect ? prev.known + 1 : prev.known,
      unknown: isCorrect ? prev.unknown : prev.unknown + 1
    }));
  };

  const toggleSynFavorite = (item) => toggleFavoriteOf('synonyms', item);
  const togglePhrasalFavorite = (item) => toggleFavoriteOf('phrasal', item);

  // ── EFFECTS ──────────────────────────────────────────────────────────────────

  // OAuth redirect fix
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    const path = window.location.pathname || "";
    if (path === "/auth/google" || path.startsWith("/auth/google")) {
      window.location.replace(`/api/auth/google${window.location.search || ""}`);
    }
  }, []);

  // Token/user restore on load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthCode = params.get('code');
    const errorParam = params.get('error');
    if (errorParam) {
      if (errorParam === 'auth_cancel') alert("Giriş iptal edildi.");
      else alert("Giriş sırasında bir hata oluştu: " + errorParam);
      window.history.replaceState({}, document.title, "/");
      return;
    }
    if (oauthCode) {
      // Google dönüşü: tek kullanımlık kod adres çubuğunda, geçmişte ve üçüncü taraf
      // betiklerde kalmasın; hemen silinir, sonra sunucuda oturum anahtarına çevrilir.
      window.history.replaceState({}, document.title, "/");
      fetch(apiUrl("/api/auth/exchange"), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: oauthCode }),
      })
        .then(async (res) => { const data = await readResponseJson(res); if (!res.ok || !data?.token) throw new Error(data?.error); return data; })
        .then(({ token, user: exchangedUser }) => {
          const userObj = { ...(exchangedUser || {}), token };
          setUser(userObj);
          localStorage.setItem("wb_user", JSON.stringify(userObj));
          return fetch(apiUrl("/api/profile"), { headers: { Authorization: token } })
            .then(async (res) => { const data = await readResponseJson(res); if (!res.ok) throw new Error(data?.error); return data; })
            .then((data) => {
              syncReadyRef.current = true;
              const fullUser = { ...data, token };
              setUser(fullUser);
              localStorage.setItem("wb_user", JSON.stringify(fullUser));
              if (data.favorites) setFavorites(data.favorites);
              if (data.wrongWords) setWrongWords(data.wrongWords);
              if (data.moduleStats) setModuleStats(data.moduleStats);
              if (data.practiceHistory) setPracticeHistory(data.practiceHistory);
              if (data.stats) setStats(data.stats);
            })
            .catch(() => {});
        })
        .catch(() => alert("Google ile giriş tamamlanamadı. Lütfen tekrar deneyin."));
    } else {
      const savedUser = localStorage.getItem("wb_user");
      if (savedUser) {
        try {
          const parsedUser = JSON.parse(savedUser);
          if (parsedUser && parsedUser.token) {
            setUser(parsedUser);
            fetch(apiUrl("/api/me"), { headers: { Authorization: parsedUser.token } })
              .then(async (r) => {
                if (r.status === 401) { onLogout(); return null; } // oturum süresi dolmuş ya da şifre değişmiş
                return readResponseJson(r);
              })
              .then((me) => {
                if (me && me.user) {
                  syncReadyRef.current = true;
                  const merged = { ...parsedUser, ...me.user, token: parsedUser.token };
                  setUser(merged);
                  localStorage.setItem("wb_user", JSON.stringify(merged));
                  if (me.user.favorites) setFavorites(me.user.favorites);
                  if (me.user.wrongWords) setWrongWords(me.user.wrongWords);
                  if (me.user.moduleStats) setModuleStats(me.user.moduleStats);
                  if (me.user.practiceHistory) setPracticeHistory(me.user.practiceHistory);
                  if (me.user.stats) setStats(me.user.stats);
                }
              }).catch(() => { syncReadyRef.current = true; /* çevrimdışı: cihazdaki kayıt bu hesabındır */ });
          }
        } catch { localStorage.removeItem("wb_user"); }
      }
    }
  }, []);

  // Kelimeler: önbellek → API. Boş liste asla "0 kelime" diye gösterilmez;
  // hata olursa artan aralıklarla ve bağlantı dönünce yeniden denenir.
  useEffect(() => {
    try { localStorage.removeItem("ydt_words_cache_v2"); } catch { /**/ }
    let cancelled = false;
    let retryTimer = null;
    let attempt = 0;
    // Açılış ekranı en geç 8 sn sonra kapanır; liste gelmediyse sayfalar "yükleniyor" gösterir.
    const safetyTimer = setTimeout(() => setLoadingWords(false), 8000);

    const finish = (list) => {
      setWords(shuffleArray(sanitizeWordList(list)));
      setWordsStatus("ready");
      setLoadingWords(false);
      clearTimeout(safetyTimer);
    };

    let cachedRaw = null;
    try { cachedRaw = localStorage.getItem(WORDS_CACHE_KEY); } catch { /**/ }
    const fresh = readWordsCache(cachedRaw, Date.now());
    if (fresh) {
      finish(fresh);
      return () => clearTimeout(safetyTimer);
    }

    const load = async () => {
      if (cancelled) return;
      clearTimeout(retryTimer);
      setWordsRetrying(true);
      const ctrl = new AbortController();
      const timeout = setTimeout(() => ctrl.abort(), 15000);
      try {
        const res = await fetch(apiUrl("/api/words"), { signal: ctrl.signal });
        const data = res.ok ? await res.json() : null;
        if (!isUsableWordList(data)) throw new Error("words_unavailable");
        if (cancelled) return;
        const cl = sanitizeWordList(data);
        try { localStorage.setItem(WORDS_CACHE_KEY, JSON.stringify({ ts: Date.now(), words: cl })); } catch { /**/ }
        attempt = 0;
        finish(cl);
      } catch {
        if (cancelled) return;
        // Eski ama dolu bir önbellek varsa onu göster (çalışırken liste değişmesin diye
        // yeniden denenmez; bir sonraki açılışta yenilenir). Yoksa hata + yeniden dene.
        const stale = readWordsCache(cachedRaw, Date.now(), { allowStale: true });
        if (stale) {
          finish(stale);
        } else {
          setWordsStatus("error");
          setLoadingWords(false);
          clearTimeout(safetyTimer);
        }
        if (!stale) retryTimer = setTimeout(load, retryDelayMs(attempt++));
      } finally {
        clearTimeout(timeout);
        if (!cancelled) setWordsRetrying(false);
      }
    };

    wordsRetryRef.current = () => { attempt = 0; load(); };
    const onOnline = () => wordsRetryRef.current?.();
    window.addEventListener("online", onOnline);
    load();
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      clearTimeout(safetyTimer);
      window.removeEventListener("online", onOnline);
      wordsRetryRef.current = null;
    };
  }, []);

  // Splash exit timing
  useEffect(() => {
    if (!loadingWords) {
      const wait = Math.max(0, 1300 - (Date.now() - splashStartRef.current));
      const t = setTimeout(() => setSplashExiting(true), wait);
      return () => clearTimeout(t);
    }
  }, [loadingWords]);

  useEffect(() => {
    if (splashExiting) {
      const t = setTimeout(() => {
        setSplashDone(true);
      }, 780);
      return () => clearTimeout(t);
    }
  }, [splashExiting]);

  // Absolute safety: Splash must end eventually
  useEffect(() => {
    const t = setTimeout(() => {
      if (!splashDone) {
        console.warn("WordBoost: EMERGENCY - Forcing splashDone after 15s absolute timeout.");
        setSplashDone(true);
      }
    }, 15000);
    return () => clearTimeout(t);
  }, [splashDone]);

  // Feedback auto-clear
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => { setFeedback(null); setFeedbackMessage(''); }, feedback.milestone ? 1400 : 820);
    return () => clearTimeout(t);
  }, [feedback]);

  // Auto-advance in room
  useEffect(() => {
    if (!isInRoom || !isHost || !isAutoAdvance || !practiceWords.length) return;
    const t = setTimeout(() => nextWord(), 15000);
    return () => clearTimeout(t);
  }, [isInRoom, isHost, isAutoAdvance, currentWordIndex, practiceWords.length]);

  // Odaya girip çıkınca ya da odanın seviyesi değişince deste baştan başlar
  useEffect(() => {
    setCurrentWordIndex(0);
  }, [isInRoom, roomCode, roomLevel]);

  // Yöneticinin kartını yakala; ileride olan geri çekilmez
  useEffect(() => {
    if (!isInRoom || !roomCard) return;
    const target = roomCardIndex(practiceWords, roomCard);
    setCurrentWordIndex((prev) => Math.max(prev, target));
  }, [isInRoom, roomCard, practiceWords]);

  // Yeni kart her zaman ön yüzünden açılır
  useEffect(() => {
    setIsFlipped(false); setShowHint(false); setShowExample(false);
  }, [currentWordIndex]);

  // Reset on level change
  useEffect(() => {
    setCurrentWordIndex(0); setIsFlipped(false);
    if (practiceLevel !== "CUSTOM") setCustomDeckWords(null);
  }, [practiceLevel]);

  // LocalStorage persistence
  useEffect(() => {
    localStorage.setItem('ydt_stats', JSON.stringify(stats));
    localStorage.setItem('ydt_wrongWords', JSON.stringify(wrongWords));
    localStorage.setItem('ydt_practiceHistory', JSON.stringify(practiceHistory));
    localStorage.setItem("ydt_moduleStats", JSON.stringify(moduleStats));
    localStorage.setItem("ydt_favorites_bundle", JSON.stringify(favorites));
  }, [stats, wrongWords, practiceHistory, moduleStats, favorites]);

  // Toplu eşitleme: her cevapta değil, kısa bir duraklamada tek istek. Sayfa
  // gizlenince ya da kapanınca bekleyen değişiklik hemen gönderilir.
  useEffect(() => {
    if (!user?.token || !syncReadyRef.current) return;
    const token = user.token;
    const flush = () => {
      if (!syncPendingRef.current) return;
      syncPendingRef.current = false;
      const body = JSON.stringify({ wrongWords, favorites, moduleStats, practiceHistory: practiceHistory.slice(0, 1000) });
      fetch(apiUrl('/api/profile/sync'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': token },
        body,
        keepalive: body.length < 30000, // tarayıcı sınırı 64 KB (UTF-8)
      }).catch(() => { syncPendingRef.current = true; });
    };
    if (!syncPendingRef.current) syncPendingSinceRef.current = Date.now();
    syncPendingRef.current = true;
    // Ara vermeden çalışılsa bile en geç 10 saniyede bir gönder
    const maxWait = 10000 - (Date.now() - syncPendingSinceRef.current);
    const timer = setTimeout(flush, Math.max(0, Math.min(2500, maxWait)));
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
    };
  }, [wrongWords, favorites, moduleStats, practiceHistory, user?.token]);

  // Socket events
  useEffect(() => {
    socket.on('connect', () => console.log('Socket connected'));
    socket.on('connect_error', () => { setError('Sunucuya bağlanılamıyor'); setLoading(false); });
    socket.on('user-joined', ({ username: un, socketId }) => {
      setUsers(prev => (prev || []).find(u => u.username === un) ? prev : [...(prev || []), { username: un, socketId }]);
    });
    socket.on('user-left', ({ username: un }) => setUsers(prev => prev.filter(u => u.username !== un)));
    socket.on('sync-stats', ({ stats: ns, users: us }) => { setRoomStats({ ...ns }); if (us) setUsers([...us]); });
    socket.on('sync-word', (card) => setRoomCard(card));
    socket.on('sync-deck', (deck) => { setRoomLevel(deck.level); setRoomCard(deck); });
    socket.on('host-assigned', () => setIsHost(true));
    socket.on('error', ({ message }) => { setError(message); setLoading(false); });
    return () => {
      socket.off('connect'); socket.off('connect_error'); socket.off('sync-deck'); socket.off('host-assigned');
      socket.off('user-joined'); socket.off('user-left'); socket.off('sync-stats'); socket.off('sync-word'); socket.off('error');
    };
  }, []);

  // Admin shortcut & hash nav
  useEffect(() => {
    const onKey = (e) => { if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") { e.preventDefault(); setCurrentView("admin"); window.location.hash = "admin"; } };
    const onHash = () => { if (window.location.hash === "#admin") setCurrentView("admin"); };
    onHash();
    window.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", onHash);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("hashchange", onHash); };
  }, []);

  // URL Popstate
  useEffect(() => {
    const onPop = () => {
      const { view, siteInfoTab: tab, wordLevel, wotdSlug: slug, profileUsername: profile } = viewForPath(window.location.pathname);
      setCurrentView(view);
      if (tab) setSiteInfoTab(tab);
      if (view === "word-list") setSelectedLevel(wordLevel || "ALL");
      if (view === "word-of-the-day") setWotdSlug(slug || null);
      if (view === "public-profile") setProfileUsername(profile || null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Removed history.replaceState loop for safety


  return (
    <ErrorBoundary>
      {!splashDone ? (
        <StartupScreen exiting={splashExiting} />
      ) : (
    <div className="app">
      <header className="header">
        <Navbar 
          currentView={currentView} 
          setCurrentView={(v) => { if (v === "word-of-the-day") setWotdSlug(null); setCurrentView(v); }}
          user={user}
          onLogoutClick={() => setShowLogoutConfirm(true)}
          onLoginClick={() => setShowLogin(true)}
          siteInfoTab={siteInfoTab}
          onOpenSiteInfo={(tab) => {
            const t = ["features", "about", "privacy", "terms"].includes(tab) ? tab : "features";
            setSiteInfoTab(t);
            setCurrentView("site-info");
          }}
          isInRoom={isInRoom}
          wordsCount={words?.length || 0}
          wrongWordsCount={wrongWords?.length || 0}
          favoritesCount={(favorites?.words?.length || 0) + (favorites?.synonyms?.length || 0) + (favorites?.phrasal?.length || 0)}
        />
    </header>

    <main>
      {needsWords && (
        <WordsStatusPanel
          status={wordsStatus}
          retrying={wordsRetrying}
          onRetry={() => wordsRetryRef.current?.()}
        />
      )}
      {!needsWords && (
      <Suspense fallback={<div style={{ padding: "50px", textAlign: "center", color: "var(--text-color)" }}>Yükleniyor...</div>}>
      {currentView === 'practice' && (
        <PageWithAds
          isPremium={isUserAdFree(user)}
          slotLeft={import.meta.env.VITE_ADSENSE_SLOT_PRACTICE_LEFT}
          slotRight={import.meta.env.VITE_ADSENSE_SLOT_PRACTICE_RIGHT}
          slotBottom={import.meta.env.VITE_ADSENSE_SLOT_PRACTICE_BOTTOM}
        >
          {!isInRoom ? (
            <PracticeHome
              stats={stats}
              currentWordIndex={currentWordIndex}
              practiceWords={practiceWords}
              currentWord={currentWord}
              handleAnswer={handleAnswer}
              locked={locked}
              goToOpenWord={openIndex >= 0 ? () => goToWord(openIndex) : null}
              buttonCooldown={buttonCooldown}
              prevWord={() => { setCurrentWordIndex(prev => Math.max(0, prev - 1)); setIsFlipped(false); setShowHint(false); setShowExample(false); }}
              nextWord={nextWord}
              resetStats={resetMyStats}
              combo={combo}
              setPracticeLevel={setPracticeLevel}
              practiceLevel={practiceLevel}
              isFlipped={isFlipped}
              flipCard={() => setIsFlipped(v => !v)}
              showHint={showHint}
              setShowHint={setShowHint}
              showExample={showExample}
              setShowExample={setShowExample}
              feedback={feedback}
              feedbackMessage={feedbackMessage}
              favorites={favorites.words}
              toggleFavorite={toggleFavorite}
              speakWord={speakWord}
              loadingWords={loadingWords}
              practiceHistory={practiceHistory}
              user={user}
              setCurrentView={setCurrentView}
              wrongWordsCount={wrongWords?.length || 0}
            />
          ) : (
          <PracticeView 
            isInRoom={isInRoom}
            stats={stats}
            users={users}
            roomStats={roomStats}
            username={username}
            currentWordIndex={currentWordIndex}
            practiceWords={practiceWords}
            currentWord={currentWord}
            handleAnswer={handleAnswer}
            locked={locked}
            buttonCooldown={buttonCooldown}
            prevWord={() => setCurrentWordIndex(prev => Math.max(0, prev - 1))}
            nextWord={nextWord}
            resetStats={resetMyStats}
            setPracticeLevel={(level) => socket.emit('change-level', { level })}
            practiceLevel={roomLevel}
            isFlipped={isFlipped}
            flipCard={() => setIsFlipped(!isFlipped)}
            showHint={showHint}
            setShowHint={setShowHint}
            showExample={showExample}
            setShowExample={setShowExample}
            feedback={feedback}
            feedbackMessage={feedbackMessage}
            favorites={favorites.words}
            toggleFavorite={toggleFavorite}
            speakWord={speakWord}
            isHost={isHost}
            isAutoAdvance={isAutoAdvance}
            setIsAutoAdvance={setIsAutoAdvance}
            startCustomPractice={startCustomPractice}
            loadingWords={loadingWords}
          />
          )}
        </PageWithAds>
      )}

      {currentView === 'test' && (
        <PageWithAds isPremium={isUserAdFree(user)}>
          <TestView
            words={words}
            wrongWords={wrongWords}
            setWrongWords={setWrongWords}
            setCurrentView={setCurrentView}
            speakWord={speakWord}
            initialSource={testSource}
            onSourceUsed={() => setTestSource('all')}
          />
        </PageWithAds>
      )}

      {currentView === 'dashboard' && (
        <DashboardView 
          stats={stats} 
          words={words}
          practiceHistory={practiceHistory}
          wrongWords={wrongWords}
          moduleStats={moduleStats}
          user={user}
          onLevelSelect={(lvl) => { setPracticeLevel(lvl); setCurrentView('practice'); }}
          onStartCustom={startCustomPractice}
          onViewChange={setCurrentView}
          speakWord={speakWord}
        />
      )}

      {currentView === 'favorites' && (
        <FavoritesView 
          wordFavorites={favorites.words}
          synonymFavorites={favorites.synonyms}
          phrasalFavorites={favorites.phrasal}
          toggleWordFavorite={toggleFavorite}
          toggleSynFavorite={toggleSynFavorite}
          togglePhrasalFavorite={togglePhrasalFavorite}
          currentTab={currentFavTab}
          setCurrentTab={setCurrentFavTab}
          speakWord={speakWord}
          onViewChange={setCurrentView}
          onStartCustom={startCustomPractice}
        />
      )}

      {currentView === 'word-of-the-day' && (
        <WordOfTheDayView
          slug={wotdSlug}
          onSelectSlug={setWotdSlug}
          speakWord={speakWord}
          setCurrentView={setCurrentView}
        />
      )}

      {currentView === 'word-list' && (
        <WordListView 
          words={uniqueWords} 
          searchTerm={searchTerm} 
          setSearchTerm={setSearchTerm} 
          filteredWords={filteredWords}
          favorites={favorites.words}
          toggleFavorite={toggleFavorite}
          selectedLevel={selectedLevel}
          setSelectedLevel={setSelectedLevel}
          speakWord={speakWord}
        />
      )}

      {currentView === 'synonyms-list' && (
        <SynonymListView
          words={words}
          level={synListLevel}
          setLevel={setSynListLevel}
          searchTerm={synListSearch}
          setSearchTerm={setSynListSearch}
          favorites={favorites.synonyms}
          toggleFavorite={toggleSynFavorite}
          speakWord={speakWord}
        />
      )}

      {currentView === 'phrasal-list' && (
        <PhrasalListView
          words={words}
          level={phrasalListLevel}
          setLevel={setPhrasalListLevel}
          searchTerm={phrasalListSearch}
          setSearchTerm={setPhrasalListSearch}
          favorites={favorites.phrasal}
          toggleFavorite={togglePhrasalFavorite}
          speakWord={speakWord}
        />
      )}

      {currentView === 'wrong-words' && (
        <WrongWordsView
          wrongWords={wrongWords}
          setWrongWords={setWrongWords}
          speakWord={speakWord}
          onStartCustom={startCustomPractice}
          onStartTest={() => { setTestSource('wrong'); setCurrentView('test'); }}
          onViewChange={setCurrentView}
        />
      )}

      {currentView === 'ai-writing' && (
        <AiWritingView 
          user={user} 
          onGoPremium={() => setShowPricing(true)} 
          onGoChat={() => setCurrentView('ai-chat')} 
        />
      )}
      
      {currentView === 'ai-chat' && (
        <AiChatView 
          user={user} 
          onGoPremium={() => setShowPricing(true)} 
          onGoWriting={() => setCurrentView('ai-writing')} 
        />
      )}

      {currentView === 'synonyms' && <SynonymsView words={words} playSound={playSound} onTrackAnswer={trackModuleAnswer} />}
      {currentView === 'phrasal-verbs' && <PhrasalVerbsView words={words} playSound={playSound} onTrackAnswer={trackModuleAnswer} />}
      {currentView === 'speaking' && (
        <SpeakingView 
          words={words} 
          playSound={playSound} 
          onTrackAnswer={trackModuleAnswer} 
          favorites={favorites} 
          toggleWordFavorite={toggleFavorite}
          toggleSynFavorite={toggleSynFavorite}
          togglePhrasalFavorite={togglePhrasalFavorite}
        />
      )}
      {currentView === 'classroom' && <ClassroomView user={user} setCurrentView={setCurrentView} startCustomPractice={startCustomPractice} />}
      {currentView === 'pricing' && <PricingPage user={user} onBack={() => setCurrentView('practice')} onGoPremium={() => setShowPricing(true)} />}
      {currentView === 'profile' && (
        <ProfileView user={user} setUser={setUser} logout={onLogout} setCurrentView={setCurrentView} onLogin={() => setShowLogin(true)} speakWord={speakWord} practiceHistory={practiceHistory} words={words} onLevelSelect={(lvl) => { setPracticeLevel(lvl); setCurrentView('practice'); }} />
      )}
      {currentView === 'public-profile' && (
        <PublicProfileView
          username={profileUsername}
          viewer={user}
          setCurrentView={setCurrentView}
          onLogin={() => setShowLogin(true)}
          onResolved={onProfileResolved}
          speakWord={speakWord}
        />
      )}
      {currentView === 'leaderboard' && <LeaderboardView user={user} onOpenProfile={openProfile} />}
      {currentView === 'matching-game' && <MatchingGame words={words} setCurrentView={setCurrentView} />}
      {currentView === 'draw-reveal' && (
        <DrawRevealGame 
          words={words} 
          user={user} 
          onUpdateStats={(isCorrect, term) => trackModuleAnswer("draw", isCorrect, undefined, term)} 
          speakWord={speakWord} 
          favorites={favorites?.words || []} 
          toggleFavorite={toggleFavorite} 
          playSound={playSound}
          onReward={(data) => {
            setUser((prev) => (prev ? { ...prev, badges: data.badges } : prev));
            if (data.newBadges?.length > 0) setNewBadgeNotification({ badges: data.newBadges });
          }}
          onOpenCollection={() => setCurrentView('collection')}
          onLogin={() => setShowLogin(true)}
        />
      )}
      {currentView === 'collection' && <CollectionView user={user} onPlay={() => setCurrentView('draw-reveal')} onLogin={() => setShowLogin(true)} />}
      {currentView === 'room-menu' && <RoomMenuView username={username} createRoom={createRoom} joinRoom={joinRoom} loading={loading} error={error} />}
      {currentView === 'room' && <RoomView roomCode={roomCode} users={users} username={username} isHost={isHost} setCurrentView={setCurrentView} leaveRoom={leaveRoom} />}
      {currentView === 'admin' && <AdminPanel setCurrentView={setCurrentView} onLogout={onLogout} />}
      {currentView === "site-info" && (
        <SiteInfoPage
          tab={siteInfoTab}
          onTabChange={(t) => {
            const x = ["features", "about", "privacy", "terms"].includes(t) ? t : "features";
            setSiteInfoTab(x);
          }}
          onBack={() => setCurrentView("practice")}
        />
      )}
      </Suspense>
      )}
    </main>

    {showLogin && (
      <LoginModal
        onLogin={(u) => {
          setUser(u);
          localStorage.setItem("wb_user", JSON.stringify(u));
          if (u && u.token) {
            fetch(apiUrl("/api/me"), { headers: { Authorization: u.token } })
              .then(async (r) => readResponseJson(r))
              .then((me) => {
                if (me && me.ok && me.user) {
                  syncReadyRef.current = true;
                  const merged = { ...u, ...me.user, token: u.token };
                  setUser(merged);
                  localStorage.setItem("wb_user", JSON.stringify(merged));
                  if (me.user.favorites) setFavorites(me.user.favorites);
                  if (me.user.wrongWords) setWrongWords(me.user.wrongWords);
                  if (me.user.moduleStats) setModuleStats(me.user.moduleStats);
                  if (me.user.practiceHistory) setPracticeHistory(me.user.practiceHistory);
                  if (me.user.stats) setStats(me.user.stats);
                }
              })
              .catch(() => {});
          }
          setShowLogin(false);
        }}
        onClose={() => setShowLogin(false)}
      />
    )}

    {showPricing && (
      <PricingModal
        user={user}
        onClose={() => setShowPricing(false)}
      />
    )}

    {showLogoutConfirm && (
      <div className="logout-overlay">
        <div className="logout-modal">
          <h3>Çıkış yapmak istediğine emin misin?</h3>
          <div className="logout-buttons">
            <button className="confirm-btn" onClick={onLogout}>Evet, çıkış yap</button>
            <button className="cancel-btn" onClick={() => setShowLogoutConfirm(false)}>Vazgeç</button>
          </div>
        </div>
      </div>
    )}

    {newBadgeNotification && newBadgeNotification.badges && newBadgeNotification.badges.length > 0 && (
      <div className="badge-notification-overlay" onClick={() => setNewBadgeNotification(null)}>
        <div className="badge-notification-modal" onClick={e => e.stopPropagation()}>
          <h3>🎉 Yeni Rozet{newBadgeNotification.badges.length > 1 ? 'ler' : ''} Kazandın!</h3>
          <div className="badge-notification-list">
            {newBadgeNotification.badges.map((b, idx) => {
              if (!b) return null;
              const bId = typeof b === 'string' ? b : (b.id || '');
              const info = BADGES[bId] || { icon: b.icon || '🏆', name: b.name || bId || 'Yeni Rozet', desc: b.desc || '' };
              return (
                <div key={bId || idx} className="badge-notification-item">
                  <span className="badge-notification-icon">{info.icon}</span>
                  <div>
                    <strong>{info.name}</strong>
                    <p>{info.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <button className="badge-notification-btn" onClick={() => setNewBadgeNotification(null)}>
            Tamam
          </button>
        </div>
      </div>
    )}

  </div>
    )}
    <ConsentBanner />
    </ErrorBoundary>
  );
}

export default App;