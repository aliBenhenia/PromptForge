const mongoose = require('mongoose');

// Reuse one connection across serverless invocations.
let connecting = null;

async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connecting) {
    const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!uri) throw new Error('MONGODB_URI is not set');
    connecting = mongoose
      .connect(uri, {
        dbName: process.env.MONGODB_DB || 'promptforge',
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 8000,
      })
      .catch((err) => {
        connecting = null; // let the next request retry
        throw err;
      });
  }
  await connecting;
  if (mongoose.connection.readyState !== 1) {
    connecting = null;
    return connectDB();
  }
  return mongoose.connection;
}

module.exports = connectDB;
