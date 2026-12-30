// Runs Claddy's AI away from the page, so typing and scrolling stay smooth while it thinks.
import { WebWorkerMLCEngineHandler } from '../vendor/webllm.js';
const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (m) => handler.onmessage(m);
