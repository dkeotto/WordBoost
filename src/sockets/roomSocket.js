const { Room } = require('../models');
const { generateRoomCode } = require('../lib/roomHelpers');
const { roomUsers, roomStats, roomHosts, roomDecks } = require('../lib/roomState');

const LEVELS = ['ALL', 'YDT', 'A1-A2', 'B1-B2', 'B1-C2', 'C1-C2', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const NAME_ERROR = 'Geçerli kullanıcı adı girin (2-30 karakter)';

const cleanLevel = (level) => (LEVELS.includes(level) ? level : 'ALL');
const cleanName = (name) => (typeof name === 'string' ? name.trim() : '');
const isValidName = (name) => name.length >= 2 && name.length <= 30 && !(name in {});
const emptyStat = () => ({ studied: 0, known: 0, unknown: 0, avatar: '' });

function getUsersFromStats(roomCode) {
  const stats = roomStats.get(roomCode) || {};
  const hostName = roomHosts.get(roomCode);

  return Object.entries(stats).map(([username, userStat]) => ({
    username,
    isHost: hostName === username,
    avatar: userStat.avatar || '',
    studied: userStat.studied || 0,
    known: userStat.known || 0
  }));
}

async function createMongoRoom(username) {
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      return await Room.create({
        code: generateRoomCode(),
        host: username,
        users: [{ username, ...emptyStat() }],
        isActive: true,
      });
    } catch (e) {
      if (e && e.code === 11000) continue; // kod dolu, yenisini dene
      throw e;
    }
  }
  return null;
}

function registerRoomSocket(io) {
  const syncStats = (roomCode) => io.to(roomCode).emit('sync-stats', {
    stats: roomStats.get(roomCode) || {},
    users: getUsersFromStats(roomCode)
  });

  /** Kimlik istemciden değil, bu bağlantının odaya girerken aldığı kayıttan okunur. */
  async function leaveCurrentRoom(socket) {
    const member = roomUsers.get(socket.id);
    if (!member) return;
    const { roomCode, username } = member;
    roomUsers.delete(socket.id);
    socket.leave(roomCode);

    const stats = roomStats.get(roomCode);
    if (stats) delete stats[username];

    const remaining = [...roomUsers.entries()]
      .filter(([, u]) => u.roomCode === roomCode)
      .sort(([, a], [, b]) => a.joinedAt - b.joinedAt);

    if (remaining.length === 0) {
      roomStats.delete(roomCode);
      roomHosts.delete(roomCode);
      roomDecks.delete(roomCode);
      try {
        await Room.updateOne({ code: roomCode }, { $set: { isActive: false } });
      } catch (error) {
        console.error('Error closing room:', error);
      }
      return;
    }

    if (roomHosts.get(roomCode) === username) {
      const [nextSocketId, next] = remaining[0];
      roomHosts.set(roomCode, next.username);
      io.to(nextSocketId).emit('host-assigned');
    }
    io.to(roomCode).emit('user-left', { username, socketId: socket.id });
    syncStats(roomCode);
  }

  const hostRoom = (socket) => {
    const member = roomUsers.get(socket.id);
    return member && roomHosts.get(member.roomCode) === member.username ? member.roomCode : null;
  };

  io.on('connection', (socket) => {
    // ODA OLUŞTURMA - yönetici burada belirlenir
    socket.on('create-room', async (payload, callback) => {
      const reply = typeof callback === 'function' ? callback : () => {};
      try {
        const username = cleanName(payload?.username);
        if (!isValidName(username)) return reply({ success: false, error: NAME_ERROR });

        await leaveCurrentRoom(socket);
        const room = await createMongoRoom(username);
        if (!room) return reply({ success: false, error: 'Oda kodu üretilemedi, tekrar dene' });

        const roomCode = room.code;
        const deck = { level: cleanLevel(payload.level), wordIndex: 0, term: null };
        roomHosts.set(roomCode, username);
        roomStats.set(roomCode, { [username]: emptyStat() });
        roomDecks.set(roomCode, deck);
        roomUsers.set(socket.id, { roomCode, username, joinedAt: Date.now(), answered: new Set() });
        socket.join(roomCode);

        reply({
          success: true, roomCode, isHost: true, deck,
          users: getUsersFromStats(roomCode), stats: roomStats.get(roomCode)
        });
        syncStats(roomCode);
      } catch (error) {
        console.error('Error creating room:', error);
        reply({ success: false, error: 'Oda oluşturulamadı' });
      }
    });

    // ODAYA KATILMA
    socket.on('join-room', async (payload, callback) => {
      const reply = typeof callback === 'function' ? callback : () => {};
      try {
        const username = cleanName(payload?.username);
        const roomCode = String(payload?.roomCode || '').trim().toUpperCase();
        if (!isValidName(username)) return reply({ success: false, error: NAME_ERROR });
        if (roomCode.length !== 6) return reply({ success: false, error: 'Geçerli oda kodu girin (6 haneli)' });

        await leaveCurrentRoom(socket);
        const room = await Room.findOne({ code: roomCode });
        const stats = roomStats.get(roomCode);
        if (!room || !room.isActive || !stats) {
          return reply({ success: false, error: 'Oda bulunamadı veya kapalı' });
        }
        if (stats[username]) {
          return reply({ success: false, error: 'Bu kullanıcı adı odada kullanılıyor' });
        }

        stats[username] = emptyStat();
        roomUsers.set(socket.id, { roomCode, username, joinedAt: Date.now(), answered: new Set() });
        socket.join(roomCode);

        reply({
          success: true, roomCode, isHost: false, deck: roomDecks.get(roomCode),
          users: getUsersFromStats(roomCode), stats
        });
        socket.to(roomCode).emit('user-joined', { username, socketId: socket.id, isHost: false, studied: 0, known: 0 });
        syncStats(roomCode);
      } catch (error) {
        console.error('Error joining room:', error);
        reply({ success: false, error: 'Odaya katılınamadı' });
      }
    });

    // PUAN: herkes yalnızca kendi puanını artırır; bir kelime odada bir kez sayılır
    socket.on('update-stats', (payload) => {
      const member = roomUsers.get(socket.id);
      const mine = member && roomStats.get(member.roomCode)?.[member.username];
      if (!mine) return;
      const known = Number(payload?.known) > 0;
      if (!known && !(Number(payload?.unknown) > 0)) return;
      const term = typeof payload.term === 'string' ? payload.term.trim().toLowerCase().slice(0, 100) : '';
      if (!term || member.answered.has(term)) return;
      member.answered.add(term);
      mine.studied += 1;
      if (known) mine.known += 1;
      else mine.unknown += 1;
      syncStats(member.roomCode);
    });

    // KELİME DEĞİŞTİRME (sadece yönetici)
    socket.on('change-word', (payload) => {
      const roomCode = hostRoom(socket);
      const wordIndex = payload?.wordIndex;
      if (!roomCode || !Number.isInteger(wordIndex) || wordIndex < 0) return;
      const term = typeof payload.term === 'string' ? payload.term.slice(0, 100) : null;
      const deck = { level: roomDecks.get(roomCode)?.level || 'ALL', wordIndex, term };
      roomDecks.set(roomCode, deck);
      socket.to(roomCode).emit('sync-word', deck);
    });

    // SEVİYE DEĞİŞTİRME (sadece yönetici): deste herkes için baştan başlar
    socket.on('change-level', (payload) => {
      const roomCode = hostRoom(socket);
      if (!roomCode || !LEVELS.includes(payload?.level)) return;
      const deck = { level: payload.level, wordIndex: 0, term: null };
      roomDecks.set(roomCode, deck);
      io.to(roomCode).emit('sync-deck', deck);
    });

    socket.on('leave-room', () => leaveCurrentRoom(socket));
    socket.on('disconnect', () => leaveCurrentRoom(socket));
  });
}

module.exports = { registerRoomSocket };
