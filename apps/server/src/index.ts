import os from 'node:os';
import path from 'node:path';
import { FocusTickStore } from './store.js';
import { createFocusTickServer } from './server.js';

const PORT = Number(process.env.FOCUSTICK_PORT ?? 47821);
const HOST = process.env.FOCUSTICK_HOST ?? '127.0.0.1';
const DB_PATH =
  process.env.FOCUSTICK_DB ??
  path.join(os.homedir(), '.focustick', 'focustick.sqlite');

const store = new FocusTickStore(DB_PATH);
const server = createFocusTickServer(store);

server.listen(PORT, HOST, () => {
  console.log(`FocusTick sync & blocker API listening on http://${HOST}:${PORT}`);
});
