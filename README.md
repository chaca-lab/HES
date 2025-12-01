Acrel Payment Bridge (NestJS + Redis + BullMQ)

A NestJS app that replaces the original Python FastAPI + scripts.
Handles payment webhooks → queues → Acrel SalePower API seamlessly 

What I converted / implemented

src/payment/payment.controller.ts — /payment-webhook POST endpoint.
Wraps incoming JSON as { timestamp, payload } and LPUSHes it into Redis list payment_queue.

src/bridge/bridge.service.ts + src/bridge/bridge.controller.ts —
Logic to:

Login to Acrel API 

List meters & resolve meterSn → meterId 🔗

Call SalePower API 

Cache tokens & meter IDs (Redis + in-memory)

src/redis/redis.module.ts — global ioredis provider used by services & controllers.

Standalone worker (BullMQ-based) 

src/worker/worker.ts → consumes payment_queue and calls Acrel SalePower.

src/worker/bridge2.worker.ts → alternate worker (mirrors original Python bridge2.py BRPOP-based behavior).

Utility scripts 

scripts/simulate_payments.js → sends a sample POST to the webhook.

scripts/balance.ts → logs into Acrel and writes a formatted meter_data.txt.

Config files

package.json, tsconfig.json, .env.example

Required software

Node.js (v18+ recommended, v20.x used here)

npm

Redis (local or remote)

⚙️Important .env variables

Create .env in project root (or update .env.example).

PORT=4000
REDIS_HOST=localhost
REDIS_PORT=6379

# Acrel credentials
ACREL_USERNAME=chacaenergy
ACREL_PASSWORD_HASHED=e4e4be826c6be95d152e4f0696724d00
ACREL_PROJECT_ID=3763


Optional overrides (if vendor changes endpoints):

ACREL_LOGIN_URL=...
ACREL_METER_LIST_URL=...
ACREL_SALEPOWER_URL=...
ACREL_BALANCE_URL=...

Install dependencies

From project root:

# if needed, clean up old deps
rm -rf node_modules package-lock.json
npm cache clean --force

# install fresh
npm install

Useful npm scripts

npm run start:dev → start Nest app in watch mode (API only)

npm run build → compile TypeScript to dist/

npm run worker:dev → run worker in dev via ts-node

npm run worker:prod → run compiled worker

If worker script is missing, run manually:

node dist/src/worker/worker.js

Run locally (step-by-step)

Ensure .env is ready ✅

Start Redis:

redis-server


Check with:

redis-cli
ping   # should return PONG


Start Nest API:

npm run start:dev


(Default port: 4000 — change via .env if needed)

Start Worker (in another terminal):

npm run worker:dev
# OR compiled
npm run build
node dist/src/worker/worker.js


Test end-to-end with simulator 🧪

$env:WEBHOOK_URL='http://localhost:4000/payment-webhook'
node scripts/simulate_payments.js


Expected → API responds:

{"status":"success","message":"Payment received"}


Worker logs job processing.

Fetch balance data:

npx ts-node scripts/balance.ts


Output → meter_data.txt in project root.

Common issues & fixes

Port in use → change PORT in .env or kill process (netstat -ano | findstr :3000).

Redis ECONNREFUSED → start Redis / check host + port.

BullMQ error: maxRetriesPerRequest must be null → set in ioredis config.

TypeScript HttpModule errors → use axios or install @nestjs/axios.

.env not loaded in scripts → always import 'dotenv/config'.

Project structure (quick map)
src/
 ├─ app.module.ts         # Module wiring
 ├─ main.ts               # Nest bootstrap
 ├─ redis/redis.module.ts # Redis provider
 ├─ payment/              # Webhook controller + service
 ├─ bridge/               # Acrel bridge logic + controller
 └─ worker/               # BullMQ workers
scripts/                  # simulate_payments.js, balance.ts

Runtime Flow

POST /payment-webhook → payload wrapped { timestamp, payload } → LPUSH payment_queue.

Worker consumes job → resolves meterSn → meterId → calls Acrel SalePower API.

On success ✅ → updates balance. On fail ❌ → logs to dead-letter queue payment_dlq.

Scripts like balance.ts can fetch & export meter list → meter_data.txt.
