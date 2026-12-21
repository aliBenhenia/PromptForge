require('dotenv').config();
const app = require('./app');

// Vercel imports the app; anywhere else this file starts a normal server.
if (require.main === module) {
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`PromptForge API running on port ${port}`));
}

module.exports = app;
