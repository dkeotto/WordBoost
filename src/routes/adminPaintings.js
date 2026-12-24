const express = require('express');
const { randomBytes } = require('crypto');
const { PaintingEdit } = require('../models');
const { requireAdmin } = require('../middleware/auth');
const { PAINTINGS } = require('../constants/paintings');
const { openPaintings, cleanPainting, decodeJpeg, isPaintingId } = require('../lib/paintingCatalog');
const { pushAdminError } = require('../state');

const router = express.Router();

/** Tabloyu kaydeder. id "new" ise ekler. image: yeni JPEG (base64); null: özgün görsele dön. */
router.put('/admin/paintings/:id', requireAdmin, async (req, res) => {
  try {
    const isNew = req.params.id === 'new';
    const id = isNew ? `tablo-${randomBytes(6).toString('hex')}` : req.params.id;
    if (!isPaintingId(id)) return res.status(400).json({ error: 'Geçersiz tablo' });
    const builtIn = Object.hasOwn(PAINTINGS, id);
    const edits = await PaintingEdit.find().lean();
    if (!isNew && !builtIn && !edits.some((e) => e.id === id)) return res.status(404).json({ error: 'Tablo bulunamadı' });

    const { error, value } = cleanPainting(req.body);
    if (error) return res.status(400).json({ error });
    const rest = edits.filter((e) => e.id !== id);
    if (Object.keys(openPaintings([...rest, { id, ...value }])).length === 0) {
      return res.status(400).json({ error: 'En az bir tablo oyunda kalmalı' });
    }

    const update = { $set: value };
    const { image } = req.body;
    if (image) {
      const data = decodeJpeg(image);
      if (!data) return res.status(400).json({ error: 'Görsel okunamadı ya da çok büyük' });
      update.$set.image = data;
      update.$set.imageVersion = Date.now();
    } else if (isNew) {
      return res.status(400).json({ error: 'Yeni tablo için görsel seç' });
    } else if (image === null && builtIn) {
      update.$unset = { image: 1, imageVersion: 1 };
    }
    const painting = await PaintingEdit.findOneAndUpdate({ id }, update, { upsert: true, returnDocument: 'after' })
      .select('-_id -__v').lean();
    delete painting.image;
    res.json({ painting });
  } catch (e) {
    console.error('Painting save error:', e);
    pushAdminError(e.message, { path: 'admin/paintings' });
    res.status(500).json({ error: 'Tablo kaydedilemedi' });
  }
});

module.exports = router;
