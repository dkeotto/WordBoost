/**
 * Resim bulmaca koleksiyonu: tablo kimliği → nadirlik. Hangi tablonun çıkacağını sunucu seçer.
 * Ad, ressam, değer ve görsel adresi ön yüzde: ydt-kelime-pratigi/src/constants/paintings.js
 * (kimlik ve nadirlikler aynı olmalı; tests/collection.test.mjs denetler).
 */
const PAINTINGS = {
  "mona-lisa": "legendary",
  "starry-night": "legendary",
  "pearl-earring": "legendary",
  "the-scream": "legendary",
  "the-kiss": "ultra",
  "great-wave": "ultra",
  "school-of-athens": "ultra",
  "tortoise-trainer": "ultra",
  "las-meninas": "ultra",
  "night-watch": "ultra",
  "arnolfini": "ultra",
  "sunflowers": "rare",
  "cafe-terrace": "rare",
  "wanderer": "rare",
  "impression-sunrise": "rare",
  "american-gothic": "rare",
  "milkmaid": "rare",
  "sunday-afternoon": "rare",
  "napoleon-alps": "rare",
  "hunters-snow": "rare",
  "water-lilies": "common",
  "moulin-galette": "common",
  "whistlers-mother": "common",
  "the-swing": "common",
  "gleaners": "common",
  "card-players": "common",
  "temeraire": "common",
  "rainy-day": "common",
  "hay-wain": "common",
  "flaming-june": "common",
};

module.exports = { PAINTINGS };
