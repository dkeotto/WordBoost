// BADGE CONSTANTS (Backend `src/constants/badges.js` ile aynı olmalı)
export const BADGES = {
  newbie: { id: 'newbie', icon: '🐣', name: 'Yeni Başlayan', desc: 'Aramıza hoş geldin!' },
  streak_3: { id: 'streak_3', icon: '🔥', name: '3 Günlük Seri', desc: '3 gün üst üste çalıştın!' },
  streak_7: { id: 'streak_7', icon: '⚡', name: 'Haftalık Seri', desc: '7 gün üst üste çalıştın!' },
  streak_30: { id: 'streak_30', icon: '🚀', name: 'Aylık Seri', desc: '30 gün üst üste çalıştın! İnanılmaz!' },
  known_100: { id: 'known_100', icon: '🧠', name: 'Kelime Avcısı', desc: '100 kelime öğrendin!' },
  known_500: { id: 'known_500', icon: '🎓', name: 'Kelime Ustası', desc: '500 kelime öğrendin!' },
  known_1000: { id: 'known_1000', icon: '👑', name: 'Kelime Kralı', desc: '1000 kelime öğrendin!' },
  night_owl: { id: 'night_owl', icon: '🦉', name: 'Gece Kuşu', desc: 'Gece 00:00 - 05:00 arası çalıştın.' },
  early_bird: { id: 'early_bird', icon: '🌅', name: 'Erkenci Kuş', desc: 'Sabah 05:00 - 09:00 arası çalıştın.' },
  weekend_warrior: { id: 'weekend_warrior', icon: '🎉', name: 'Hafta Sonu Savaşçısı', desc: 'Hafta sonu çalışmayı ihmal etmedin.' },
  painter: { id: 'painter', icon: '🎨', name: 'Ressam', desc: 'İlk tablono tamamlayarak sanata olan ilgini gösterdin!' },
  collector_3: { id: 'collector_3', icon: '🖼️', name: 'Koleksiyoner', desc: '3 farklı tabloyu koleksiyonuna kattın!' },
  collector_10: { id: 'collector_10', icon: '🏛️', name: 'Kıdemli Koleksiyoner', desc: '10 farklı tablo topladın!' },
  collector_20: { id: 'collector_20', icon: '💎', name: 'Usta Koleksiyoner', desc: '20 farklı tablo topladın!' },
  collector_30: { id: 'collector_30', icon: '🏆', name: 'Efsane Koleksiyoner', desc: '30 tablonun tamamını topladın!' },
};

/** Rozetlerin çizgi simgeleri (emoji yerine). */
const BADGE_ICONS = {
  newbie: "sparkle",
  streak_3: "flame",
  streak_7: "bolt",
  streak_30: "trophy",
  known_100: "book",
  known_500: "school",
  known_1000: "crown",
  night_owl: "star",
  early_bird: "calendar",
  weekend_warrior: "target",
  painter: "palette",
  collector_3: "layers",
  collector_10: "star",
  collector_20: "trophy",
  collector_30: "crown",
};

export function badgeIcon(id) {
  return BADGE_ICONS[id] || "trophy";
}
