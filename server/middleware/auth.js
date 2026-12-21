const User = require('../models/User');
const { verify } = require('../utils/tokens');

const auth = async (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authentication token, access denied' });

  let decoded;
  try {
    decoded = await verify(token, 'session');
  } catch (error) {
    return res.status(401).json({ error: 'Token is not valid' });
  }

  try {
    const user = await User.findById(decoded.id);
    if (!user || (user.tokenVersion || 0) !== decoded.v) {
      return res.status(401).json({ error: 'Session expired, please sign in again' });
    }
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = auth;
