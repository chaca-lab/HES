// FILE: src/app.module.ts
import { Module } from '@nestjs/common';
import { PaymentModule } from './payment/payment.module';
import { BridgeModule } from './bridge/bridge.module';
import { RedisModule } from './redis/redis.module';


@Module({
imports: [RedisModule, PaymentModule, BridgeModule],
})
export class AppModule {}