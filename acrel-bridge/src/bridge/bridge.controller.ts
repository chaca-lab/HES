// FILE: src/bridge/bridge.controller.ts
import { Controller, Post, Body, Get, Param, Query } from '@nestjs/common';
import { BridgeService } from './bridge.service';

@Controller('bridge')
export class BridgeController {
  constructor(private readonly bridge: BridgeService) {}

  @Post('sale')
  async sale(@Body() body: { meterSn: string; amount: number; transactionId?: string }) {
    const { meterSn, amount, transactionId } = body;
    return this.bridge.salePowerByMeterSn(meterSn, amount, transactionId);
  }

  @Post('simulate')
  async simulate(@Body() body: { meterSn: string; amount: number; transactionId?: string }) {
    const { meterSn, amount, transactionId } = body;
    return this.bridge.simulateSale(meterSn, amount, transactionId);
  }

  @Get('meter/:sn')
  async getMeterId(@Param('sn') sn: string) {
    const id = await this.bridge.getMeterId(sn);
    return { meterSn: sn, meterId: id };
  }

  @Get('balance/:sn')
  async getBalance(@Param('sn') sn: string) {
    const res = await this.bridge.getMeterBalanceBySn(sn);
    return res;
  }
}
