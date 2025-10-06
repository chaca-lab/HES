// FILE: src/worker/worker.ts
import 'dotenv/config';
import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import axios from 'axios';

const connection = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: Number(process.env.REDIS_PORT || 6379),
  maxRetriesPerRequest: null,
});

const queue = new Queue('payment_queue', { connection });

const worker = new Worker(
  'payment_queue',
  async job => {
    const event = job.data as any;
    console.log('Processing', event);
    const payload = event.payload;
    const meterSn = payload.meter_no || payload.meterNo || payload.meter;
    const amount = payload.amount;
    const transaction_id = payload.transaction_id || payload.transactionId || `${Date.now()}`;

    const tokenRes = await axios.post('https://iot.acrel-eem.com/basic/prepayment/app/login', {
      username: process.env.ACREL_USERNAME,
      password: process.env.ACREL_PASSWORD,
    });
    const token = tokenRes.data.data;

    // Fetch meters
    const metersRes = await axios.post(
      'https://iot.acrel-eem.com/basic/prepayment/app/appProjectMeterList',
      { keyword: '', projectId: process.env.ACREL_PROJECT_ID || '3763', energyId: '1', pageSize: 20, pageIndex: 1 },
      { headers: { token } },
    );
    const meter = (metersRes.data.data || []).find((m: any) => m.meterSn === meterSn);
    if (!meter) throw new Error('Meter not found');

    const saleRes = await axios.post(
      'https://iot.acrel-eem.com/basic/prepayment/app/SalePower',
      { chargeMoney: amount, projectId: process.env.ACREL_PROJECT_ID || '3763', meterId: meter.id, orderNo: transaction_id },
      { headers: { token } },
    );

    console.log('SalePower result', saleRes.data);
  },
  { connection },
);

worker.on('completed', job => console.log('Job completed', job.id));
worker.on('failed', (job, err) => console.error('Job failed', job?.id, err));

console.log('Worker started');
