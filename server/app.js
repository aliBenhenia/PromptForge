const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const connectDB = require('./db');
const auth = require('./middleware/auth');
const { aiReady, processPrompt, rememberOidc } = require('./utils/promptForwarder');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

const allowedOrigins = (process.env.CLIENT_ORIGINS || 'https://prompt-forge-six.vercel.app,http://localhost:3000')
  .split(',')
  .map((o) => o.trim());

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '100kb' }));
app.use(rememberOidc);
app.use((req, res, next) => {
  req.body ??= {};
  next();
});
app.use(morgan('tiny'));

const status = async (req, res) => {
  let database = 'connected';
  try {
    await connectDB();
  } catch (error) {
    console.error('Database error:', error.message);
    database = 'disconnected';
  }
  const ai = aiReady() ? 'configured' : 'missing key';
  const ok = database === 'connected' && ai === 'configured';
  res.status(ok ? 200 : 503).json({ name: 'PromptForge API', status: ok ? 'ok' : 'not ready', database, ai });
};
app.get('/', status);
app.get('/health', status);

// Asks the AI one question. Preview builds are private, so visitors cannot use it.
if (process.env.VERCEL_ENV === 'preview') {
  app.get('/ai-check', async (req, res) => {
    try {
      res.json({ answer: await processPrompt('generate-regex', 'Match a 4-digit year') });
    } catch (error) {
      res.status(503).json({ error: error.message });
    }
  });
}

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
}));
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error('Database error:', error.message);
    res.status(503).json({ error: 'The database is not available right now. Please try again.' });
  }
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/tools', auth, require('./routes/tools'));
app.use('/api/user', auth, require('./routes/user'));
app.use('/api/stats', auth, require('./routes/stats'));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((error, req, res, next) => {
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' });
  console.error('Unhandled error:', error);
  res.status(500).json({ error: 'Server error' });
});

module.exports = app;
