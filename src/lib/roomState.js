const rooms = new Map();        // roomCode -> room bilgileri
const roomUsers = new Map();    // socket.id -> { roomCode, username, joinedAt }
const roomStats = new Map();    // roomCode -> { username: { studied, known, unknown, avatar } }
const roomHosts = new Map();    // roomCode -> hostUsername
const roomDecks = new Map();    // roomCode -> { level, wordIndex, term } (yöneticinin bulunduğu kart)

module.exports = { rooms, roomUsers, roomStats, roomHosts, roomDecks };
