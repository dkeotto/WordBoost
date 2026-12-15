const express = require('express');
const { Room } = require('../models');
const { generateRoomCode } = require('../lib/roomHelpers');

const router = express.Router();

router.post('/rooms', async (req, res) => {
  try {
    const { username, avatar } = req.body;

    if (!username) {
      return res.status(400).json({ error: "Username gerekli" });
    }

    const roomCode = generateRoomCode();

    const newRoom = await Room.create({
      code: roomCode,
      host: username,
      users: [{
        username,
        avatar: avatar || "??",
        studied: 0,
        known: 0,
        unknown: 0
      }],
      isActive: true
    });

    res.json({
      success: true,
      roomCode: newRoom.code
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Room olu?turulamad?" });
  }
});

router.get('/rooms/:code', async (req, res) => {
  const room = await Room.findOne({ code: req.params.code });

  if (room && room.isActive) {
    res.json({ success: true, room });
  } else {
    res.status(404).json({ success: false, error: 'Room not found' });
  }
});
// T?M KEL?MELER? GET?R

// Yard?mc? fonksiyon: Oda kullan?c?lar?n? stats'tan olu?tur

module.exports = router;
