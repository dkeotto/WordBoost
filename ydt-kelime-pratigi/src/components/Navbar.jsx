import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { openConsentDialog } from '../utils/consentStorage';
import Icon from './Icon';
import './Navbar.css';

const MOBILE_MQ = '(max-width: 1099px)';

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(MOBILE_MQ).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_MQ);
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return isMobile;
}

const Navbar = ({
  currentView,
  setCurrentView,
  user,
  onLogoutClick,
  onLoginClick,
  onOpenSiteInfo = () => { },
  siteInfoTab = "features",
  isInRoom,
  wordsCount,
  wrongWordsCount,
  favoritesCount
}) => {
  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const navRef = useRef(null);

  const isPremium = useMemo(() => {
    if (!user) return false;
    if (user.isPremium) return true;
    if (user.premiumUntil) {
      const t = new Date(user.premiumUntil).getTime();
      return !Number.isNaN(t) && t > Date.now();
    }
    return false;
  }, [user]);

  const closeAll = () => {
    setOpenMenu(null);
    setDrawerOpen(false);
  };

  const go = (view) => {
    setCurrentView(view);
    closeAll();
  };

  const goInfo = (tab) => {
    if (typeof onOpenSiteInfo === 'function') onOpenSiteInfo(tab);
    closeAll();
  };

  // Açık menü: dışarı tıklayınca ya da Esc ile kapanır.
  useEffect(() => {
    if (!openMenu && !drawerOpen) return undefined;
    const onDoc = (e) => {
      if (openMenu && navRef.current && !navRef.current.contains(e.target)) setOpenMenu(null);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu, drawerOpen]);

  // Çekmece açıkken sayfa kaymasın.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = prev; };
  }, [drawerOpen]);

  useEffect(() => {
    if (!isMobile) setDrawerOpen(false);
    setOpenMenu(null);
  }, [isMobile]);

  const roomView = isInRoom ? 'room' : 'room-menu';
  const infoActive = (tab) => currentView === 'site-info' && siteInfoTab === tab;

  // Menü yapısı: masaüstünde açılır menüler, telefonda başlıklı bölümler.
  const groups = [
    { key: 'practice', label: 'Çalış', icon: 'study', view: 'practice' },
    { key: 'test', label: 'Test', icon: 'test', view: 'test' },
    {
      key: 'words', label: 'Kelimeler', icon: 'book',
      items: [
        { label: 'Tüm kelimeler', icon: 'layers', view: 'word-list', count: wordsCount },
        { label: 'Günün kelimesi', icon: 'calendar', view: 'word-of-the-day' },
        { label: 'Eş anlamlılar', icon: 'link', view: 'synonyms-list' },
        { label: 'Phrasal verb listesi', icon: 'puzzle', view: 'phrasal-list' },
        { divider: true },
        { label: 'Yanlışlarım', icon: 'repeat', view: 'wrong-words', count: wrongWordsCount },
        { label: 'Favorilerim', icon: 'star', view: 'favorites', count: favoritesCount },
      ],
    },
    {
      key: 'games', label: 'Oyunlar', icon: 'game',
      items: [
        { label: 'Eşleştirme', icon: 'grid', view: 'matching-game' },
        { label: 'Eş anlamlı oyunu', icon: 'link', view: 'synonyms' },
        { label: 'Phrasal verb oyunu', icon: 'puzzle', view: 'phrasal-verbs' },
        { label: 'Resim bulmaca', icon: 'palette', view: 'draw-reveal' },
        { label: 'Koleksiyonum', icon: 'layers', view: 'collection' },
        { label: isInRoom ? 'Oda (aktif)' : 'Arkadaşlarla oda', icon: 'users', view: roomView, active: currentView === 'room-menu' || currentView === 'room' },
        { divider: true },
        { label: 'Liderlik tablosu', icon: 'trophy', view: 'leaderboard' },
      ],
    },
    {
      key: 'ai', label: 'Yapay zekâ', icon: 'sparkle',
      items: [
        { label: 'Yazma asistanı', icon: 'pen', view: 'ai-writing', hint: 'Metnini düzelt ve geliştir' },
        { label: 'Sohbet', icon: 'chat', view: 'ai-chat', hint: 'İngilizce pratik konuşma' },
        { label: 'Konuşma pratiği', icon: 'mic', view: 'speaking', hint: 'Telaffuzunu dene' },
      ],
    },
    { key: 'dashboard', label: 'Panel', icon: 'chart', view: 'dashboard' },
    {
      key: 'more', label: 'Daha fazla', icon: 'grid', compact: true,
      items: [
        { label: 'Sınıf', icon: 'school', view: 'classroom' },
        { label: 'Fiyatlar', icon: 'card', view: 'pricing' },
        { divider: true },
        { label: 'Özellikler', icon: 'sparkle', info: 'features', active: infoActive('features') },
        { label: 'Hakkında', icon: 'info', info: 'about', active: infoActive('about') },
        { label: 'Gizlilik', icon: 'shield', info: 'privacy', active: currentView === 'privacy' || infoActive('privacy') },
        { label: 'Kullanım şartları', icon: 'doc', info: 'terms', active: currentView === 'terms' || infoActive('terms') },
        { label: 'Çerez tercihleri', icon: 'cookie', action: () => { closeAll(); openConsentDialog(); } },
      ],
    },
  ];

  const itemActive = (it) => (it.active !== undefined ? it.active : Boolean(it.view) && currentView === it.view);
  const groupActive = (g) => (g.items ? g.items.some((it) => !it.divider && itemActive(it)) : currentView === g.view);

  const runItem = (it) => {
    if (it.action) it.action();
    else if (it.info) goInfo(it.info);
    else go(it.view);
  };

  const renderItem = (it, i) =>
    it.divider ? (
      <div key={`d${i}`} className="wbnav-divider" role="separator" />
    ) : (
      <button
        key={it.label}
        type="button"
        role="menuitem"
        className={`wbnav-item ${itemActive(it) ? 'is-active' : ''}`}
        onClick={() => runItem(it)}
      >
        <Icon name={it.icon} size={17} />
        <span className="wbnav-item-text">
          <span>{it.label}</span>
          {it.hint ? <small>{it.hint}</small> : null}
        </span>
        {typeof it.count === 'number' && it.count > 0 ? <span className="wbnav-count">{it.count.toLocaleString('tr-TR')}</span> : null}
      </button>
    );

  const avatar = (() => {
    if (!user) return null;
    const a = user.avatar;
    if (typeof a === 'string' && (a.startsWith('http') || a.startsWith('data:'))) {
      return <img src={a} className="wbnav-avatar-img" alt="" />;
    }
    if (typeof a === 'string' && a.trim()) return <span className="wbnav-avatar-emoji">{a}</span>;
    return <Icon name="user" size={16} />;
  })();

  const displayName = user ? user.nickname || user.username : '';

  const accountMenu = user ? (
    <div className={`wbnav-drop ${openMenu === 'account' ? 'is-open' : ''}`}>
      <button
        type="button"
        className="wbnav-account"
        aria-haspopup="menu"
        aria-expanded={openMenu === 'account'}
        onClick={() => setOpenMenu((m) => (m === 'account' ? null : 'account'))}
      >
        <span className="wbnav-avatar">{avatar}</span>
        <span className="wbnav-account-name">{displayName}</span>
        <Icon name="chevronDown" size={14} className="wbnav-caret" />
      </button>
      {openMenu === 'account' && (
        <div className="wbnav-panel wbnav-panel--right" role="menu">
          <div className="wbnav-panel-head">
            <strong>{displayName}</strong>
            <span>{isPremium ? 'Premium üye' : 'Ücretsiz hesap'}</span>
          </div>
          <button type="button" role="menuitem" className={`wbnav-item ${currentView === 'profile' ? 'is-active' : ''}`} onClick={() => go('profile')}>
            <Icon name="user" size={17} /><span className="wbnav-item-text"><span>Profilim</span></span>
          </button>
          <button type="button" role="menuitem" className={`wbnav-item ${currentView === 'dashboard' ? 'is-active' : ''}`} onClick={() => go('dashboard')}>
            <Icon name="chart" size={17} /><span className="wbnav-item-text"><span>İlerleme panelim</span></span>
          </button>
          <div className="wbnav-divider" role="separator" />
          <button type="button" role="menuitem" className="wbnav-item wbnav-item--danger" onClick={() => { closeAll(); onLogoutClick(); }}>
            <Icon name="logout" size={17} /><span className="wbnav-item-text"><span>Çıkış yap</span></span>
          </button>
        </div>
      )}
    </div>
  ) : null;

  const rightSide = (
    <div className="wbnav-right">
      {user && (
        <span className="wbnav-chip" title="Art arda çalıştığın gün sayısı">
          <Icon name="flame" size={15} />
          {user.streak || 0} gün
        </span>
      )}
      {!isPremium && (
        <button type="button" className="wbnav-btn wbnav-btn--primary" onClick={() => go('pricing')}>
          <Icon name="crown" size={16} />
          <span>Premium</span>
        </button>
      )}
      {isPremium && <span className="wbnav-pro" title="Premium üyelik aktif">PRO</span>}
      {user ? accountMenu : (
        <button type="button" className="wbnav-btn" onClick={() => { closeAll(); onLoginClick(); }}>
          <Icon name="login" size={16} />
          <span>Giriş yap</span>
        </button>
      )}
    </div>
  );

  const desktopLinks = (
    <ul className="wbnav-links">
      {groups.map((g) =>
        g.items ? (
          <li key={g.key} className={`wbnav-drop ${openMenu === g.key ? 'is-open' : ''}`}>
            <button
              type="button"
              className={`wbnav-link ${groupActive(g) ? 'is-active' : ''} ${g.compact ? 'wbnav-link--icon' : ''}`}
              aria-haspopup="menu"
              aria-expanded={openMenu === g.key}
              aria-label={g.compact ? g.label : undefined}
              title={g.compact ? g.label : undefined}
              onClick={() => setOpenMenu((m) => (m === g.key ? null : g.key))}
            >
              {g.compact ? <Icon name="menu" size={18} /> : <>{g.label}<Icon name="chevronDown" size={14} className="wbnav-caret" /></>}
            </button>
            {openMenu === g.key && (
              <div className={`wbnav-panel ${g.compact ? 'wbnav-panel--right' : ''}`} role="menu">
                {g.items.map(renderItem)}
              </div>
            )}
          </li>
        ) : (
          <li key={g.key}>
            <button
              type="button"
              className={`wbnav-link ${currentView === g.view ? 'is-active' : ''}`}
              aria-current={currentView === g.view ? 'page' : undefined}
              onClick={() => go(g.view)}
            >
              {g.label}
            </button>
          </li>
        )
      )}
    </ul>
  );

  const tab = drawerOpen ? 0 : -1;

  const drawer =
    isMobile &&
    typeof document !== 'undefined' &&
    createPortal(
      <div className={`wbnav-drawer ${drawerOpen ? 'is-open' : ''}`} aria-hidden={!drawerOpen}>
        <button type="button" className="wbnav-scrim" tabIndex={tab} aria-label="Menüyü kapat" onClick={closeAll} />
        <aside className="wbnav-sheet" role="dialog" aria-modal="true" aria-label="Menü">
          <div className="wbnav-sheet-head">
            {user ? (
              <button type="button" className="wbnav-sheet-user" onClick={() => go('profile')} tabIndex={tab}>
                <span className="wbnav-avatar">{avatar}</span>
                <span>
                  <strong>{displayName}</strong>
                  <small>{isPremium ? 'Premium üye' : 'Ücretsiz hesap'} · {user.streak || 0} gün seri</small>
                </span>
              </button>
            ) : (
              <span className="wbnav-sheet-title">Menü</span>
            )}
            <button type="button" className="wbnav-iconbtn" onClick={closeAll} aria-label="Kapat" tabIndex={tab}>
              <Icon name="close" size={18} />
            </button>
          </div>
          <div className="wbnav-sheet-body">
            <div className="wbnav-quick">
              {groups.filter((g) => !g.items).map((g) => (
                <button
                  key={g.key}
                  type="button"
                  className={`wbnav-quick-btn ${currentView === g.view ? 'is-active' : ''}`}
                  onClick={() => go(g.view)}
                  tabIndex={tab}
                >
                  <Icon name={g.icon} size={20} />
                  {g.label}
                </button>
              ))}
            </div>
            {groups.filter((g) => g.items).map((g) => (
              <section key={g.key} className="wbnav-section">
                <h3>{g.label}</h3>
                {g.items.filter((it) => !it.divider).map(renderItem)}
              </section>
            ))}
          </div>
          <div className="wbnav-sheet-foot">
            {!isPremium && (
              <button type="button" className="wbnav-btn wbnav-btn--primary" onClick={() => go('pricing')} tabIndex={tab}>
                <Icon name="crown" size={16} /> Premium'a geç
              </button>
            )}
            {user ? (
              <button type="button" className="wbnav-btn" onClick={() => { closeAll(); onLogoutClick(); }} tabIndex={tab}>
                <Icon name="logout" size={16} /> Çıkış yap
              </button>
            ) : (
              <button type="button" className="wbnav-btn" onClick={() => { closeAll(); onLoginClick(); }} tabIndex={tab}>
                <Icon name="login" size={16} /> Giriş yap
              </button>
            )}
          </div>
        </aside>
      </div>,
      document.body
    );

  return (
    <>
      <nav className="wbnav" ref={navRef} aria-label="Ana menü">
        <div className="wbnav-inner">
          <button type="button" className="wbnav-logo" onClick={() => go('practice')} aria-label="WordBoost ana sayfa">
            {logoFailed ? null : (
              <img src="/wb-logo.png" alt="" className="wbnav-logo-img" onError={() => setLogoFailed(true)} />
            )}
            <span className="wbnav-wordmark">WordBoost</span>
          </button>

          {!isMobile && desktopLinks}

          {isMobile ? (
            <div className="wbnav-right">
              {user && (
                <span className="wbnav-chip" title="Art arda çalıştığın gün sayısı">
                  <Icon name="flame" size={15} />
                  {user.streak || 0}
                </span>
              )}
              {!user && (
                <button type="button" className="wbnav-btn wbnav-btn--sm" onClick={() => { closeAll(); onLoginClick(); }}>
                  Giriş yap
                </button>
              )}
              <button
                type="button"
                className="wbnav-iconbtn"
                onClick={() => setDrawerOpen(true)}
                aria-label="Menüyü aç"
                aria-expanded={drawerOpen}
              >
                <Icon name="menu" size={20} />
              </button>
            </div>
          ) : rightSide}
        </div>
      </nav>
      {drawer}
    </>
  );
};

export default Navbar;
