// server.js'i veritabanı olmadan açmak için: bağlantı ve açılıştaki sorgular taklit edilir.
const mongoose = require('mongoose');
mongoose.connect = async () => mongoose;
const { User, AiChatThread } = require('../../src/models');
User.deleteMany = async () => ({ deletedCount: 0 });
AiChatThread.syncIndexes = async () => [];
