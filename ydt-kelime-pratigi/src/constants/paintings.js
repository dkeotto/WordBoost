import { apiUrl } from "../utils/apiUrl.js";

/**
 * Resim bulmaca koleksiyonu. Tabloların tümü kamu malıdır; görseller Wikimedia Commons'tan gelir.
 * Kimlik ve nadirlikler sunucudaki src/constants/paintings.js ile aynı olmalı.
 */
const COMMONS = "https://thumb.wikimedia.org/wikipedia/commons/thumb/";

export const RARITIES = {
  common: { label: "Yaygın", rank: 0 },
  rare: { label: "Nadir", rank: 1 },
  ultra: { label: "Ultra nadir", rank: 2 },
  legendary: { label: "Efsane", rank: 3 },
};

// file: Commons'taki klasör ve dosya adı. x, y: kare kırpmada görünecek bölüm (yüzde, yoksa orta).
export const PAINTINGS = [
  { id: "mona-lisa", rarity: "legendary", value: 250, title: "Mona Lisa", artist: "Leonardo da Vinci", year: 1503, file: "e/ec/Mona_Lisa%2C_by_Leonardo_da_Vinci%2C_from_C2RMF_retouched.jpg", y: 12 },
  { id: "starry-night", rarity: "legendary", value: 230, title: "Yıldızlı Gece", artist: "Vincent van Gogh", year: 1889, file: "e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg" },
  { id: "pearl-earring", rarity: "legendary", value: 210, title: "İnci Küpeli Kız", artist: "Johannes Vermeer", year: 1665, file: "0/0f/1665_Girl_with_a_Pearl_Earring.jpg", y: 30 },
  { id: "the-scream", rarity: "legendary", value: 200, title: "Çığlık", artist: "Edvard Munch", year: 1893, file: "c/c5/Edvard_Munch%2C_1893%2C_The_Scream%2C_oil%2C_tempera_and_pastel_on_cardboard%2C_91_x_73_cm%2C_National_Gallery_of_Norway.jpg", y: 70 },
  { id: "the-kiss", rarity: "ultra", value: 120, title: "Öpücük", artist: "Gustav Klimt", year: 1908, file: "4/40/The_Kiss_-_Gustav_Klimt_-_Google_Cultural_Institute.jpg" },
  { id: "great-wave", rarity: "ultra", value: 115, title: "Büyük Dalga", artist: "Katsushika Hokusai", year: 1831, file: "a/a5/Tsunami_by_hokusai_19th_century.jpg" },
  { id: "school-of-athens", rarity: "ultra", value: 110, title: "Atina Okulu", artist: "Raffaello", year: 1511, file: "4/49/%22The_School_of_Athens%22_by_Raffaello_Sanzio_da_Urbino.jpg" },
  { id: "tortoise-trainer", rarity: "ultra", value: 110, title: "Kaplumbağa Terbiyecisi", artist: "Osman Hamdi Bey", year: 1906, file: "4/4a/Osman_Hamdi_Bey_-_The_Tortoise_Trainer_-_Google_Art_Project.jpg", y: 65 },
  { id: "las-meninas", rarity: "ultra", value: 105, title: "Nedimeler", artist: "Diego Velázquez", year: 1656, file: "3/31/Las_Meninas%2C_by_Diego_Vel%C3%A1zquez%2C_from_Prado_in_Google_Earth.jpg", y: 90 },
  { id: "night-watch", rarity: "ultra", value: 100, title: "Gece Devriyesi", artist: "Rembrandt", year: 1642, file: "3/3a/La_ronda_de_noche%2C_por_Rembrandt_van_Rijn.jpg" },
  { id: "arnolfini", rarity: "ultra", value: 90, title: "Arnolfini'nin Evlenmesi", artist: "Jan van Eyck", year: 1434, file: "3/33/Van_Eyck_-_Arnolfini_Portrait.jpg", y: 35 },
  { id: "sunflowers", rarity: "rare", value: 60, title: "Ayçiçekleri", artist: "Vincent van Gogh", year: 1888, file: "4/46/Vincent_Willem_van_Gogh_127.jpg" },
  { id: "cafe-terrace", rarity: "rare", value: 58, title: "Gece Kafe Terası", artist: "Vincent van Gogh", year: 1888, file: "2/21/Vincent_Willem_van_Gogh_-_Cafe_Terrace_at_Night_%28Yorck%29.jpg" },
  { id: "wanderer", rarity: "rare", value: 55, title: "Sis Denizinin Üzerindeki Gezgin", artist: "Caspar David Friedrich", year: 1818, file: "b/b9/Caspar_David_Friedrich_-_Wanderer_above_the_sea_of_fog.jpg" },
  { id: "impression-sunrise", rarity: "rare", value: 55, title: "İzlenim: Gün Doğumu", artist: "Claude Monet", year: 1872, file: "5/59/Monet_-_Impression%2C_Sunrise.jpg" },
  { id: "american-gothic", rarity: "rare", value: 50, title: "Amerikan Gotiği", artist: "Grant Wood", year: 1930, file: "c/cc/Grant_Wood_-_American_Gothic_-_Google_Art_Project.jpg", y: 25 },
  { id: "milkmaid", rarity: "rare", value: 50, title: "Sütçü Kız", artist: "Johannes Vermeer", year: 1658, file: "2/20/Johannes_Vermeer_-_Het_melkmeisje_-_Google_Art_Project.jpg" },
  { id: "sunday-afternoon", rarity: "rare", value: 45, title: "Grande Jatte Adası'nda Bir Pazar", artist: "Georges Seurat", year: 1884, file: "7/7d/A_Sunday_on_La_Grande_Jatte%2C_Georges_Seurat%2C_1884.jpg" },
  { id: "napoleon-alps", rarity: "rare", value: 42, title: "Napolyon Alpleri Geçerken", artist: "Jacques-Louis David", year: 1801, file: "3/31/David_-_Napoleon_crossing_the_Alps_-_Malmaison1.jpg", y: 30 },
  { id: "hunters-snow", rarity: "rare", value: 40, title: "Karda Avcılar", artist: "Pieter Bruegel", year: 1565, file: "d/d8/Pieter_Bruegel_the_Elder_-_Hunters_in_the_Snow_%28Winter%29_-_Google_Art_Project.jpg" },
  { id: "water-lilies", rarity: "common", value: 25, title: "Nilüferler", artist: "Claude Monet", year: 1906, file: "a/aa/Claude_Monet_-_Water_Lilies_-_1906%2C_Ryerson.jpg" },
  { id: "moulin-galette", rarity: "common", value: 24, title: "Moulin de la Galette'te Dans", artist: "Auguste Renoir", year: 1876, file: "4/40/Auguste_Renoir_-_Dance_at_Le_Moulin_de_la_Galette_-_Mus%C3%A9e_d%27Orsay_RF_2739_%28derivative_work_-_AutoContrast_edit_in_LCH_space%29.jpg" },
  { id: "whistlers-mother", rarity: "common", value: 22, title: "Whistler'ın Annesi", artist: "James McNeill Whistler", year: 1871, file: "1/1b/Whistlers_Mother_high_res.jpg" },
  { id: "the-swing", rarity: "common", value: 20, title: "Salıncak", artist: "Jean-Honoré Fragonard", year: 1767, file: "e/eb/Fragonard%2C_The_Swing.jpg", y: 40 },
  { id: "gleaners", rarity: "common", value: 20, title: "Başak Toplayan Kadınlar", artist: "Jean-François Millet", year: 1857, file: "1/1f/Jean-Fran%C3%A7ois_Millet_-_Gleaners_-_Google_Art_Project_2.jpg" },
  { id: "card-players", rarity: "common", value: 18, title: "Kâğıt Oynayanlar", artist: "Paul Cézanne", year: 1892, file: "6/69/Les_Joueurs_de_cartes%2C_par_Paul_C%C3%A9zanne.jpg" },
  { id: "temeraire", rarity: "common", value: 16, title: "Temeraire'in Son Yolculuğu", artist: "J. M. W. Turner", year: 1839, file: "3/30/The_Fighting_Temeraire%2C_JMW_Turner%2C_National_Gallery.jpg" },
  { id: "rainy-day", rarity: "common", value: 15, title: "Paris Sokağı, Yağmurlu Gün", artist: "Gustave Caillebotte", year: 1877, file: "1/17/Gustave_Caillebotte_-_Paris_Street%3B_Rainy_Day_-_Google_Art_Project.jpg" },
  { id: "hay-wain", rarity: "common", value: 12, title: "Saman Arabası", artist: "John Constable", year: 1821, file: "d/d9/John_Constable_The_Hay_Wain.jpg" },
  { id: "flaming-june", rarity: "common", value: 10, title: "Alevli Haziran", artist: "Frederic Leighton", year: 1895, file: "8/8d/Flaming_June%2C_by_Frederic_Lord_Leighton_%281830-1896%29.jpg" },
];

/** Yöneticinin değişikliklerini uygular; hazır listede olmayanlar eklenmiş tablolardır. */
export function applyPaintingEdits(edits) {
  const byId = new Map(PAINTINGS.map((p) => [p.id, p]));
  for (const e of edits || []) byId.set(e.id, { ...byId.get(e.id), ...e });
  return [...byId.values()].map((p) => ({ x: 50, y: 50, ...p }));
}

export const paintingPosition = (p) => `${p.x ?? 50}% ${p.y ?? 50}%`;

/** Görsel adresi: yüklenen görsel ya da Commons (genişlik hazır boylardan biri olmalı: 500, 960). */
export function paintingUrl(painting, width = 960) {
  if (painting.imageVersion) return apiUrl(`/api/collection/paintings/${painting.id}/image?v=${painting.imageVersion}`);
  const name = painting.file.slice(painting.file.lastIndexOf("/") + 1);
  return `${COMMONS}${painting.file}/${width}px-${name}`;
}
