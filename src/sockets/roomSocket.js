const { User, Room, Word } = require('../models');
const { generateRoomCode } = require('../lib/roomHelpers');
const { roomUsers, roomStats, roomHosts } = require('../lib/roomState');

function getUsersFromStats(roomCode) {
  const stats = roomStats.get(roomCode) || {};
  const hostName = roomHosts.get(roomCode);
  
  return Object.entries(stats).map(([username, userStat]) => ({
    username: username,
    isHost: hostName === username,
    avatar: userStat.avatar || '??',
    studied: userStat.studied || 0,
    known: userStat.known || 0
  }));
}

// Socket.IO

function registerRoomSocket(io) {
io.on('connection', (socket) => {
  console.log('? User connected:', socket.id);
 
  // ODA OLU?TURMA - Host burada belirlenir!
  socket.on('create-room', async ({ username, avatar }, callback) => {
  try {

    if (!username || username.trim().length < 2) {
      callback?.({ success: false, error: 'Ge?erli kullan?c? ad? girin' });
      return;
    }

    const userAvatar = avatar || '??';

    console.log("Mongo'ya room yaz?l?yor...");

    let mongoRoom;
    let roomCode;
    for (let attempt = 0; attempt < 12; attempt++) {
      roomCode = generateRoomCode();
      try {
        mongoRoom = await Room.create({
          code: roomCode,
          host: username,
          users: [
            {
              username,
              avatar: "??",
              studied: 0,
              known: 0,
              unknown: 0,
            },
          ],
          isActive: true,
        });
        break;
      } catch (e) {
        if (e && e.code === 11000) continue;
        throw e;
      }
    }

    if (!mongoRoom) {
      callback?.({ success: false, error: "Oda kodu üretilemedi, tekrar dene" });
      return;
    }

    console.log("Mongo room yaz?ld?:", mongoRoom.code);

    roomHosts.set(roomCode, username);

 const initialStats = {
      [username]: {
        studied: 0,
        known: 0,
        unknown: 0,
        avatar: '??'
      }
    };

    roomStats.set(roomCode, initialStats);

    socket.join(roomCode);

    roomUsers.set(socket.id, {
      roomCode,
      username,
      isHost: true,
      joinedAt: new Date()
    });

    const users = getUsersFromStats(roomCode);

    callback({
  success: true,
  roomCode,
  avatar: '??',
  isHost: true,
  users,
  stats: initialStats
});

io.to(roomCode).emit('sync-stats', {
  stats: initialStats,
  users
});

  } catch (error) {
    console.error('Error creating room:', error);
    callback?.({ success: false, error: error.message });
  }
});
  
  // ODAYA KATILMA
  socket.on('join-room', async ({ roomCode, username, avatar }, callback) => {
    
  try {
    console.log(`?? Join attempt: ${username} -> ${roomCode}`);

    if (!username || username.trim().length < 2) {
      if (callback) callback({ success: false, error: 'Ge?erli kullan?c? ad? girin' });
      return;
    }

    if (!roomCode || roomCode.length !== 6) {
      if (callback) callback({ success: false, error: 'Ge?erli oda kodu girin (6 haneli)' });
      return;
    }

    const room = await Room.findOne({ code: roomCode });

    if (!room || !room.isActive) {
      console.log(`? Room not found: ${roomCode}`);
      if (callback) callback({ success: false, error: 'Oda bulunamad? veya kapal?' });
      return;
    }

      
      // Ayn? kullan?c? ad? kontrol? (odada aktif olanlar aras?nda)
      const currentRoomStats = roomStats.get(roomCode) || {};
      if (currentRoomStats[username]) {
        console.log(`? Username taken: ${username}`);
        if (callback) callback({ success: false, error: 'Bu kullan?c? ad? odada kullan?l?yor' });
        return;
      }
      
      // Socket odaya kat?l
      socket.join(roomCode);
      
      // Host mu kontrol et (server taraf?nda g?venlik!)
      const isHost = roomHosts.get(roomCode) === username;
      
      // Kullan?c?y? kaydet
      roomUsers.set(socket.id, { 
        roomCode, 
        username, 
        isHost,
        joinedAt: new Date()
      });
      
      // Avatar ata
      const userAvatar = avatar || '??';
      
      // Stats'a ekle
      if (!roomStats.has(roomCode)) {
        roomStats.set(roomCode, {});
      }
      const stats = roomStats.get(roomCode);
      stats[username] = { 
        studied: 0, 
        known: 0, 
        unknown: 0,
        avatar: '??'
      };
      
      // Odadaki t?m kullan?c?lar? topla (g?ncel stats ile)
      const users = getUsersFromStats(roomCode);
      
      console.log(`? ${username} joined ${roomCode}. Total users: ${users.length}`);
      
      // CALLBACK ile yan?t ver
      if (callback) {
        callback({ 
          success: true,
          roomCode, 
          users,
          isHost,  // Server taraf?nda belirlenen de?er!
          stats: stats,
          avatar: '??'
        });
      }
      
      // Di?er kullan?c?lara bildir
      socket.to(roomCode).emit('user-joined', { 
        username, 
        socketId: socket.id,
        isHost,
        avatar: '??',
        studied: 0,
        known: 0
      });
      
      // T?m odadakilere g?ncel stats g?nder (users ile birlikte)
      io.to(roomCode).emit('sync-stats', { 
        stats,
        users: users
      });
      
    } catch (error) {
      console.error('? Error joining room:', error);
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // STATS G?NCELLEME
  socket.on('update-stats', ({ roomCode, username, studied, known, unknown }) => {
  try {
    const roomStat = roomStats.get(roomCode);

    if (roomStat && roomStat[username]) {

      roomStat[username].studied += studied || 0;
      roomStat[username].known += known || 0;
      roomStat[username].unknown += unknown || 0;

      const users = getUsersFromStats(roomCode);

      io.to(roomCode).emit('sync-stats', {
        stats: roomStat,
        users
      });
    }

  } catch (error) {
    console.error("Stats error:", error);
  }
});

  // KEL?ME DE???T?RME (sadece host)
  socket.on('change-word', ({ roomCode, wordIndex }) => {
    try {
      const user = roomUsers.get(socket.id);
      const hostName = roomHosts.get(roomCode);
      
      // G?venlik kontrol?: Sadece ger?ek host de?i?tirebilir
      if (user && user.roomCode === roomCode && user.username === hostName) {
        socket.to(roomCode).emit('sync-word', { wordIndex });
        console.log(`?? Word changed to ${wordIndex} by host ${user.username}`);
      } else {
        console.log(`?? Unauthorized word change attempt by ${user?.username}`);
      }
    } catch (error) {
      console.error('Error changing word:', error);
    }
  });

  // AYRILMA
  socket.on('leave-room', ({ roomCode, username }) => {
    handleUserLeave(socket, roomCode, username);
  });
  
  // BA?LANTI KOPMA
  socket.on('disconnect', (reason) => {
    console.log('? User disconnected:', socket.id, 'Reason:', reason);
    const user = roomUsers.get(socket.id);
    if (user) {
      handleUserLeave(socket, user.roomCode, user.username);
    }
  });
  
  // AYRILMA ??LEY?C?S?
    async function handleUserLeave(socket, roomCode, username) {
  try {
    if (!roomCode || !username) return;

    roomUsers.delete(socket.id);

    const stats = roomStats.get(roomCode);
    if (stats && stats[username]) {
      delete stats[username];

      const roomEmpty = !Array.from(roomUsers.values())
        .some(u => u.roomCode === roomCode);

      if (roomEmpty) {

        const room = await Room.findOne({ code: roomCode });        

        if (room) {
          room.isActive = false;
          await room.save();
        }
        
        // Clean up server memory
        roomStats.delete(roomCode);
        roomHosts.delete(roomCode);

        console.log(`??? Room ${roomCode} is now empty, cleaned up`);

      } else {

        const hostName = roomHosts.get(roomCode);

        if (hostName === username) {
          const remainingUsers = Array.from(roomUsers.values())
            .filter(u => u.roomCode === roomCode)
            .sort((a, b) => a.joinedAt - b.joinedAt);

          if (remainingUsers.length > 0) {
            const newHost = remainingUsers[0].username;

            roomHosts.set(roomCode, newHost);

const initialStats = {
  [username]: {
    studied: 0,
    known: 0,
    unknown: 0,
    avatar: '??'
  }
};
            console.log(`?? New host assigned: ${newHost}`);
          }
        }

        const users = getUsersFromStats(roomCode);

        io.to(roomCode).emit('user-left', { username, socketId: socket.id });
        io.to(roomCode).emit('sync-stats', {
          stats,
          users
        });
      }
    }

    socket.leave(roomCode);
    console.log(`?? ${username} left room ${roomCode}`);

  } catch (error) {
    console.error('Error leaving room:', error);
  }
}
});
}

module.exports = { registerRoomSocket };
