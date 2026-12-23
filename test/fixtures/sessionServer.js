/**
 * Test server: a CACCL-generated express app with routes for reading and
 *   writing a session value. Started as a child process by
 *   test/sessionStore.test.js so each start is a fresh server process.
 * Routes: /set?v=..., /get, /destroy
 */
const genExpressApp = require('../../server/helpers/genExpressApp').default;

const app = genExpressApp({});

app.get('/set', (req, res) => {
  req.session.testValue = req.query.v;
  req.session.save((err) => {
    if (err) {
      return res.status(500).send(String(err));
    }
    return res.send('ok');
  });
});

app.get('/get', (req, res) => {
  res.json({
    sessionID: req.sessionID,
    testValue: (req.session.testValue ?? null),
  });
});

app.get('/destroy', (req, res) => {
  req.session.destroy(() => {
    res.send('destroyed');
  });
});

console.log('TEST_SERVER_READY');
