import express from 'express';
import cors from 'cors';
import http from 'http';
import { config } from './config';
import { authRouter, seedDemoUser } from './auth';
import { marketRouter } from './market/routes';
import { portfolioRouter } from './portfolio/routes';
import { alertsRouter, startAlertEngine } from './alerts/routes';
import { aiRouter } from './ai/routes';
import { market } from './market/simulator';
import { attachWss } from './ws/server';

const app = express();
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json());

app.get('/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

app.use('/auth', authRouter);
app.use('/market', marketRouter);
app.use('/portfolio', portfolioRouter);
app.use('/alerts', alertsRouter);
app.use('/ai', aiRouter);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // eslint-disable-next-line no-console
  console.error(err);
  res.status(500).json({ error: 'internal error' });
});

const server = http.createServer(app);
attachWss(server);

seedDemoUser();
market.start();
startAlertEngine();

server.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`API ready on http://localhost:${config.port}`);
});
