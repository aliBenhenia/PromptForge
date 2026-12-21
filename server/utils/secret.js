const crypto = require('crypto');
const mongoose = require('mongoose');

const Setting =
  mongoose.models.Setting ||
  mongoose.model('Setting', new mongoose.Schema({ _id: String, value: { type: String, required: true } }));

let cached = null;

// JWT_SECRET wins when it is set. Otherwise a random secret is generated once
// and kept in the database, so every server instance signs with the same one.
async function getJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (cached) return cached;
  const read = () => Setting.findById('jwt_secret').lean();
  let doc = await read();
  if (!doc) {
    try {
      await Setting.create({ _id: 'jwt_secret', value: crypto.randomBytes(48).toString('hex') });
    } catch (err) {
      if (err.code !== 11000) throw err; // another instance created it first
    }
    doc = await read();
  }
  cached = doc.value;
  return cached;
}

module.exports = getJwtSecret;
