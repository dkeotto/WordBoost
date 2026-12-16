import { useEffect, useMemo, useState } from "react";
import Icon from "../Icon";
import { buildSynonymQuestionPool, buildPhrasalQuestionPool } from "../../utils/questionGenerators";
import { isFavorite } from "../../utils/favorites";
import { SecHeader, Chips, SearchField, WordCard, EmptyState, ShowMore } from "./SecParts";
import { useShowMore, LEVEL_OPTIONS, nf } from "./secUtils";
import "./sections.css";

const WORD_LEVELS = [LEVEL_OPTIONS[0], { value: "YDT", label: "YDT" }, ...LEVEL_OPTIONS.slice(1)];

function levelTitle(level) {
  if (level === "ALL") return "Tüm kelimeler";
  if (level === "YDT") return "YDT kelimeleri";
  return `${level} seviyesi kelimeler`;
}

/* ---------------- Tüm kelimeler ---------------- */
export function WordListView({ words, searchTerm, setSearchTerm, filteredWords, selectedLevel, setSelectedLevel, favorites, toggleFavorite, speakWord }) {
  const { visible, hasMore, remaining, more } = useShowMore(filteredWords, `${selectedLevel}|${searchTerm}`);
  return (
    <div className="sec-page">
      <SecHeader
        eyebrow="Kelimeler"
        icon="layers"
        title={levelTitle(selectedLevel)}
        sub={`${nf.format(filteredWords.length)} kelime${selectedLevel !== "ALL" || searchTerm ? ` · toplam ${nf.format(words.length)}` : ""}`}
      />
      <div className="sec-toolbar">
        <SearchField value={searchTerm} onChange={setSearchTerm} placeholder="Kelime veya anlam ara" label="Kelime ara" />
        <Chips options={WORD_LEVELS} value={selectedLevel} onChange={setSelectedLevel} label="Seviye" />
      </div>
      {filteredWords.length === 0 ? (
        <EmptyState icon="book" title="Sonuç yok" text="Başka bir kelime dene ya da seviye filtresini değiştir." />
      ) : (
        <>
          <div className="sec-grid">
            {visible.map((w) => (
              <WordCard
                key={w.term}
                term={w.term}
                level={w.level}
                tag={w.ydt ? "YDT" : null}
                meaning={w.meaning}
                hint={w.hint}
                isFav={isFavorite(favorites, w)}
                onFav={() => toggleFavorite(w)}
                onSpeak={() => speakWord(w)}
              />
            ))}
          </div>
          <ShowMore hasMore={hasMore} remaining={remaining} onMore={more} />
        </>
      )}
    </div>
  );
}

/* ---------------- Eş anlamlı ve phrasal listeleri ---------------- */
function usePool(words, build) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    let cancelled = false;
    // Büyük havuzu bir sonraki karede kur; önce "yükleniyor" görünsün
    const t = setTimeout(() => {
      let pool = [];
      try {
        pool = build(words);
      } catch {
        pool = [];
      }
      if (!cancelled) setItems(pool);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [words, build]);
  return items;
}

function QuestionList({ kind, words, level, setLevel, searchTerm, setSearchTerm, favorites, toggleFavorite, speakWord }) {
  const syn = kind === "syn";
  const items = usePool(words, syn ? buildSynonymQuestionPool : buildPhrasalQuestionPool);
  const filtered = useMemo(() => {
    if (!items) return [];
    const s = (searchTerm || "").toLowerCase();
    return items.filter((q) => {
      if (level !== "ALL" && q.level !== level) return false;
      if (!s) return true;
      const text = `${syn ? q.question : q.base} ${q.correct} ${q.meaning || ""}`.toLowerCase();
      return text.includes(s);
    });
  }, [items, level, searchTerm, syn]);
  const { visible, hasMore, remaining, more } = useShowMore(filtered, `${level}|${searchTerm}`);

  return (
    <div className="sec-page">
      <SecHeader
        eyebrow={syn ? "Eş anlamlılar" : "Phrasal verbs"}
        icon={syn ? "link" : "puzzle"}
        title={syn ? "Eş anlamlı kelimeler" : "Phrasal verb listesi"}
        sub={items === null ? "Liste hazırlanıyor…" : `${nf.format(filtered.length)} kayıt`}
      />
      <div className="sec-toolbar">
        <SearchField value={searchTerm} onChange={setSearchTerm} placeholder={syn ? "Kelime veya eş anlamlı ara" : "Fiil veya anlam ara"} />
        <Chips options={LEVEL_OPTIONS} value={level} onChange={setLevel} label="Seviye" />
      </div>
      {items === null ? (
        <div className="sec-grid" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="sec-word sec-skeleton" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={syn ? "link" : "puzzle"} title="Sonuç yok" text="Aramayı veya seviye filtresini değiştir." />
      ) : (
        <>
          <div className="sec-grid">
            {visible.map((q) => {
              const key = syn ? `${q.question}__${q.correct}__${q.level}` : `${q.base}__${q.correct}__${q.level}`;
              return (
                <WordCard
                  key={key}
                  term={syn ? q.question : q.base}
                  level={q.level}
                  meaning={syn ? `≈ ${q.correct}` : q.correct}
                  hint={q.meaning || null}
                  isFav={isFavorite(favorites, key)}
                  onFav={() => toggleFavorite(key)}
                  onSpeak={() => speakWord({ term: syn ? q.question : q.correct })}
                />
              );
            })}
          </div>
          <ShowMore hasMore={hasMore} remaining={remaining} onMore={more} />
        </>
      )}
    </div>
  );
}

export function SynonymListView(props) {
  return <QuestionList kind="syn" {...props} />;
}

export function PhrasalListView(props) {
  return <QuestionList kind="phrasal" {...props} />;
}

/* ---------------- Favoriler ---------------- */
function splitKey(key) {
  const [a = "", b = "", level = ""] = String(key).split("__");
  return { a, b, level };
}

export function FavoritesView({
  wordFavorites, synonymFavorites, phrasalFavorites,
  toggleWordFavorite, toggleSynFavorite, togglePhrasalFavorite,
  currentTab, setCurrentTab, speakWord, onViewChange, onStartCustom,
}) {
  const [ownTab, setOwnTab] = useState("words");
  const tab = currentTab || ownTab;
  const setTab = setCurrentTab || setOwnTab;
  const total = wordFavorites.length + synonymFavorites.length + phrasalFavorites.length;
  const tabs = [
    { value: "words", label: "Kelimeler", count: wordFavorites.length },
    { value: "synonyms", label: "Eş anlamlılar", count: synonymFavorites.length },
    { value: "phrasal", label: "Phrasal", count: phrasalFavorites.length },
  ];
  const listView = { words: "word-list", synonyms: "synonyms-list", phrasal: "phrasal-list" }[tab];

  let body;
  if (tab === "words") {
    body = wordFavorites.length ? (
      <div className="sec-grid">
        {wordFavorites.map((w) => (
          <WordCard key={w.term} term={w.term} level={w.level} meaning={w.meaning} hint={w.hint} isFav onFav={() => toggleWordFavorite(w)} onSpeak={speakWord ? () => speakWord(w) : null} />
        ))}
      </div>
    ) : null;
  } else {
    const list = tab === "synonyms" ? synonymFavorites : phrasalFavorites;
    const toggle = tab === "synonyms" ? toggleSynFavorite : togglePhrasalFavorite;
    body = list.length ? (
      <div className="sec-grid">
        {list.map((key) => {
          const { a, b, level } = splitKey(key);
          return (
            <WordCard
              key={key}
              term={a}
              level={level || null}
              meaning={tab === "synonyms" ? `≈ ${b}` : b}
              isFav
              onFav={() => toggle(key)}
              onSpeak={speakWord ? () => speakWord({ term: tab === "synonyms" ? a : b }) : null}
            />
          );
        })}
      </div>
    ) : null;
  }

  return (
    <div className="sec-page">
      <SecHeader
        eyebrow="Favorilerim"
        icon="star"
        title="Favoriler"
        sub={total ? `${nf.format(total)} kayıtlı öğe` : "Yıldızladığın kelimeler burada toplanır."}
        actions={tab === "words" && wordFavorites.length > 0 && onStartCustom ? (
          <button type="button" className="sec-btn sec-btn--primary" onClick={() => onStartCustom(wordFavorites.map((w) => w.term))}>
            <Icon name="play" size={16} /> Bunlarla çalış
          </button>
        ) : null}
      />
      <Chips options={tabs} value={tab} onChange={setTab} label="Favori türü" className="sec-chips--tabs" />
      {body || (
        <EmptyState
          icon="star"
          title="Henüz favori yok"
          text="Listelerde veya çalışma kartında yıldıza dokunarak kelimeleri buraya ekleyebilirsin."
          action={onViewChange ? (
            <button type="button" className="sec-btn" onClick={() => onViewChange(listView)}>
              Listeye git <Icon name="arrowRight" size={16} />
            </button>
          ) : null}
        />
      )}
    </div>
  );
}

/* ---------------- Yanlışlarım ---------------- */
export function WrongWordsView({ wrongWords, setWrongWords, speakWord, onStartCustom, onStartTest, onViewChange }) {
  const count = wrongWords.length;
  const remove = (term) => setWrongWords?.((prev) => prev.filter((w) => w.term !== term));
  return (
    <div className="sec-page">
      <SecHeader
        eyebrow="Yanlışlarım"
        icon="repeat"
        title="Tekrar edilecek kelimeler"
        sub={count
          ? `${nf.format(count)} kelime seni bekliyor. Öğrendiklerini işaretle, liste kısaldıkça ilerlemeni gör.`
          : null}
        actions={count > 0 ? (
          <>
            {onStartTest && (
              <button type="button" className="sec-btn" onClick={onStartTest}>
                <Icon name="test" size={16} /> Test et
              </button>
            )}
            {onStartCustom && (
              <button type="button" className="sec-btn sec-btn--primary" onClick={() => onStartCustom(wrongWords.map((w) => w.term))}>
                <Icon name="play" size={16} /> Bunlarla çalış
              </button>
            )}
          </>
        ) : null}
      />
      {count === 0 ? (
        <EmptyState
          icon="checkCircle"
          title="Tekrar listen boş"
          text="Çalışırken ya da testte bilemediğin kelimeler buraya eklenir. Şu an bekleyen kelime yok."
          action={onViewChange ? (
            <button type="button" className="sec-btn sec-btn--primary" onClick={() => onViewChange("practice")}>
              Çalışmaya başla <Icon name="arrowRight" size={16} />
            </button>
          ) : null}
        />
      ) : (
        <div className="sec-grid">
          {wrongWords.map((w) => (
            <WordCard
              key={w.term}
              term={w.term}
              level={w.level}
              meaning={w.meaning}
              hint={w.hint}
              tone="review"
              onSpeak={speakWord ? () => speakWord(w) : null}
              footer={setWrongWords ? (
                <button type="button" className="sec-btn sec-btn--small" onClick={() => remove(w.term)}>
                  <Icon name="check" size={15} /> Öğrendim
                </button>
              ) : null}
            />
          ))}
        </div>
      )}
    </div>
  );
}
