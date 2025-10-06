// FILE: src/payment/payment.service.ts
import { Inject, Injectable } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';

@Injectable()
export class PaymentService {
  private queue: Queue;

  constructor(@Inject('REDIS_CLIENT') private readonly redisClient: any) {
    // bullmq Queue
    this.queue = new Queue('payment_queue', {
      connection: (this.redisClient as any).duplicate(),
    });
  }

  async enqueuePayment(payload: any) {
    const event = {
      timestamp: new Date().toISOString(),
      payload,
    };
    await this.queue.add('payment', event);
  }
}
