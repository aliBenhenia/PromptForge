const jwt = require('jsonwebtoken');
const getJwtSecret = require('./secret');

const sign = async (payload, expiresIn) => jwt.sign(payload, await getJwtSecret(), { expiresIn });

const verify = async (token, purpose) => {
  const decoded = jwt.verify(token, await getJwtSecret(), { algorithms: ['HS256'] });
  if (decoded.purpose !== purpose) throw new Error('Wrong token type');
  return decoded;
};

const sessionToken = (user) => sign({ id: user._id, v: user.tokenVersion || 0, purpose: 'session' }, '7d');
const twoFactorToken = (user) => sign({ id: user._id, v: user.tokenVersion || 0, purpose: '2fa' }, '10m');

module.exports = { sessionToken, twoFactorToken, verify };
