const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Room } = require('../src/models');
const { registerRoomSocket } = require('../src/sockets/roomSocket');

Room.create = async (d) => d;
Room.findOne = async ({ code }) => ({ code, isActive: true });
Room.updateOne = async () => ({});

function setup() {
  const sockets = new Map();
  const io = new EventEmitter();
  const deliver = (room, event, data, except) => {
    for (const s of sockets.values()) if (s !== except && (s.id === room || s.joined.has(room))) s.inbox.push([event, data]);
  };
  io.to = (room) => ({ emit: (e, d) => deliver(room, e, d) });
  registerRoomSocket(io);
  return (id) => {
    const s = new EventEmitter();
    Object.assign(s, {
      id, joined: new Set(), inbox: [],
      join: (r) => s.joined.add(r), leave: (r) => s.joined.delete(r),
      to: (room) => ({ emit: (e, d) => deliver(room, e, d, s) }),
    });
    sockets.set(id, s);
    io.emit('connection', s);
    s.ask = (event, data) => new Promise((ok) => s.emit(event, data, ok));
    s.last = (event) => s.inbox.filter(([e]) => e === event).at(-1)?.[1];
    return s;
  };
}
const tick = () => new Promise((r) => setTimeout(r, 5));

test('geç katılan, odanın seviyesini ve yöneticinin kartını alır', async () => {
  const connect = setup();
  const host = connect('h1');
  const made = await host.ask('create-room', { username: 'Ayşe', level: 'B2' });
  assert.equal(made.deck.level, 'B2');
  host.emit('change-word', { wordIndex: 4, term: 'infect' });
  const guest = connect('g1');
  const joined = await guest.ask('join-room', { username: 'Ali', roomCode: ` ${made.roomCode.toLowerCase()} ` });
  assert.deepEqual(joined.deck, { level: 'B2', wordIndex: 4, term: 'infect' });
  assert.equal((await connect('g2').ask('join-room', { username: 'Ali', roomCode: made.roomCode })).success, false);
});

test('kimse başkasının puanını değiştiremez, tek seferde bir puan alır', async () => {
  const connect = setup();
  const host = connect('h2');
  const { roomCode } = await host.ask('create-room', { username: 'Host' });
  const guest = connect('g3');
  await guest.ask('join-room', { username: 'Guest', roomCode });
  guest.emit('update-stats', { roomCode, username: 'Host', studied: 500, known: 500, term: 'infect' });
  assert.equal(host.last('sync-stats').stats.Host.known, 0);
  assert.equal(host.last('sync-stats').stats.Guest.known, 1);
});

test('bir kelime odada bir kez puan verir; cevap sonradan değiştirilemez', async () => {
  const connect = setup();
  const host = connect('h9');
  const { roomCode } = await host.ask('create-room', { username: 'Host' });
  for (const term of ['infect', 'infect', ' Infect ']) host.emit('update-stats', { roomCode, known: 1, term });
  host.emit('update-stats', { roomCode, unknown: 1, term: 'infect' });
  host.emit('update-stats', { roomCode, known: 1 });
  assert.deepEqual([host.last('sync-stats').stats.Host.known, host.last('sync-stats').stats.Host.unknown], [1, 0]);
  host.emit('update-stats', { roomCode, known: 1, term: 'abandon' });
  assert.equal(host.last('sync-stats').stats.Host.known, 2);
});

test('yalnızca yönetici kart ve seviye değiştirir; yönetici çıkınca sıradaki yönetici olur', async () => {
  const connect = setup();
  const host = connect('h3');
  const { roomCode } = await host.ask('create-room', { username: 'Host' });
  const guest = connect('g4');
  await guest.ask('join-room', { username: 'Guest', roomCode });
  guest.emit('change-level', { level: 'A1' });
  guest.emit('change-word', { wordIndex: 2, term: 'x' });
  assert.equal(host.last('sync-deck'), undefined);
  assert.equal(host.last('sync-word'), undefined);
  host.emit('leave-room', { roomCode, username: 'Guest' });
  await tick();
  assert.equal(guest.inbox.some(([e]) => e === 'host-assigned'), true);
  assert.deepEqual(guest.last('sync-stats').users.map((u) => [u.username, u.isHost]), [['Guest', true]]);
  guest.emit('change-level', { level: 'A1' });
  assert.equal(guest.last('sync-deck').level, 'A1');
});

test('geçersiz ad ve bozuk istek sunucuyu düşürmez', async () => {
  const s = setup()('x1');
  for (const username of [undefined, {}, 'a', '__proto__']) assert.equal((await s.ask('create-room', { username })).success, false);
  s.emit('create-room'); s.emit('join-room'); s.emit('update-stats'); s.emit('change-word'); s.emit('change-level');
  await tick();
});
