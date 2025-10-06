// FILE: src/payment/payment.controller.ts
import { Controller, Post, Body, Inject } from '@nestjs/common';


@Controller('payment-webhook')
export class PaymentController {
constructor(@Inject('REDIS_CLIENT') private readonly redisClient: any) {}


@Post()
async handleWebhook(@Body() payload: any) {
const event = {
timestamp: new Date().toISOString(),
payload,
};
try {
await this.redisClient.lpush('payment_queue', JSON.stringify(event));
return { status: 'success', message: 'Payment received' };
} catch (err) {
console.error('Failed to push to Redis', err);
return { status: 'error', message: 'Failed to enqueue payment' };
}
}
}