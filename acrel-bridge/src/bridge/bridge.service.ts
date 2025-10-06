// FILE: src/bridge/bridge.service.ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import * as crypto from 'crypto';

@Injectable()
export class BridgeService {
  private readonly logger = new Logger(BridgeService.name);
  private axios: AxiosInstance;

  // Redis client is an ioredis instance injected from RedisModule
  constructor(@Inject('REDIS_CLIENT') private readonly redisClient: any) {
    this.axios = axios.create({ timeout: 15_000 });
  }

  private ACREL_LOGIN_URL = process.env.ACREL_LOGIN_URL || 'https://iot.acrel-eem.com/basic/prepayment/app/login';
  private ACREL_METER_LIST_URL = process.env.ACREL_METER_LIST_URL || 'https://iot.acrel-eem.com/basic/prepayment/app/appProjectMeterList';
  private ACREL_SALEPOWER_URL = process.env.ACREL_SALEPOWER_URL || 'https://iot.acrel-eem.com/basic/prepayment/app/SalePower';
  private ACREL_BALANCE_URL = process.env.ACREL_BALANCE_URL || 'https://iot.acrel-eem.com/basic/prepayment/app/getMeterBalance';

  private TOKEN_KEY = 'acrel:token';
  private METER_KEY_PREFIX = 'acrel:meter:'; // + meterSn -> meterId

  /* Get token from cache or login to Acrel.*/
  async getAcrelToken(): Promise<string> {
    // check redis first
    const cached = await this.redisClient.get(this.TOKEN_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.value && new Date(parsed.expiresAt) > new Date()) {
        return parsed.value;
      }
    }

    // login
    const username = process.env.ACREL_USERNAME;
    const password = process.env.ACREL_PASSWORD;

    if (!username || !password) throw new Error('ACREL_USERNAME or ACREL_PASSWORD not set');

    try {
      const res = await this.axios.post(this.ACREL_LOGIN_URL, { username, password });
      if (res?.data && (res.data.success === '1' || res.data.code === 200 || res.data.code === '200')) {
        const token = res.data.data;
        // expiry 25 minutes from now (Acrel tokens are short-lived)
        const expiresAt = new Date(Date.now() + 25 * 60 * 1000).toISOString();
        await this.redisClient.set(this.TOKEN_KEY, JSON.stringify({ value: token, expiresAt }), 'EX', 60 * 30);
        return token;
      }
      this.logger.error('Login failed: ' + JSON.stringify(res.data));
      throw new Error('Acrel login failed');
    } catch (err) {
      this.logger.error('getAcrelToken error: ' + (err as any).message);
      throw err;
    }
  }

  /* Retrieves meterId for a given meterSn, caches in Redis */
  async getMeterId(meterSn: string, projectId = process.env.ACREL_PROJECT_ID || '3763'): Promise<string> {
    const cacheKey = this.METER_KEY_PREFIX + meterSn;
    const cached = await this.redisClient.get(cacheKey);
    if (cached) return cached;

    const token = await this.getAcrelToken();
    try {
      const res = await this.axios.post(
        this.ACREL_METER_LIST_URL,
        { keyword: '', projectId, energyId: '1', pageSize: 200, pageIndex: 1 },
        { headers: { token } },
      );
      if (res?.data && (res.data.success === '1' || Array.isArray(res.data.data))) {
        const list = res.data.data || [];
        const found = list.find((m: any) => m.meterSn === meterSn || m.meterSn === String(meterSn));
        if (found && found.id) {
          await this.redisClient.set(cacheKey, found.id, 'EX', 60 * 60 * 24); // cache 24h
          return found.id;
        }
      }
      throw new Error('Meter not found in project');
    } catch (err) {
      this.logger.error('getMeterId error: ' + (err as any).message);
      throw err;
    }
  }

  /*Call Acrel SalePower to push credit to a meterId */
  async sendSalePower(meterId: string, amount: number, transactionId: string) {
    const token = await this.getAcrelToken();
    const payload = {
      chargeMoney: amount,
      projectId: process.env.ACREL_PROJECT_ID || '3763',
      meterId,
      orderNo: transactionId,
    };
    try {
      const res = await this.axios.post(this.ACREL_SALEPOWER_URL, payload, { headers: { token } });
      this.logger.log(`SalePower result: ${JSON.stringify(res.data)}`);
      return res.data;
    } catch (err) {
      this.logger.error('sendSalePower error: ' + (err as any).message);
      throw err;
    }
  }

  /*take a meterSn and amount, resolve meterId and send SalePower.*/
  async salePowerByMeterSn(meterSn: string, amount: number, transactionId?: string) {
    const tx = transactionId || `tx_${Date.now()}`;
    const meterId = await this.getMeterId(meterSn);
    return this.sendSalePower(meterId, amount, tx);
  }

  /* Simulate a sale locally.*/
  async simulateSale(meterSn: string, amount: number, transactionId?: string) {
    const tx = transactionId || `sim_${Date.now()}`;
    // Write a record to Redis for test purposes
    const key = `simulate:${tx}`;
    const record = { meterSn, amount, transactionId: tx, createdAt: new Date().toISOString() };
    await this.redisClient.set(key, JSON.stringify(record), 'EX', 60 * 60);
    return { success: '1', message: 'Simulated', data: record };
  }

  /**
   * Retrieve meter balance from Acrel (if endpoint exists)
   */
  async getMeterBalanceBySn(meterSn: string) {
    const meterId = await this.getMeterId(meterSn);
    const token = await this.getAcrelToken();
    try {
      const res = await this.axios.post(
        this.ACREL_BALANCE_URL,
        { meterId, projectId: process.env.ACREL_PROJECT_ID || '3763' },
        { headers: { token } },
      );
      return res.data;
    } catch (err) {
      this.logger.error('getMeterBalanceBySn error: ' + (err as any).message);
      throw err;
    }
  }

  /*ACREL_AES_KEY and ACREL_AES_IV in env.*/
  aesDecrypt(base64Cipher: string) {
    const keyRaw = process.env.ACREL_AES_KEY;
    const ivRaw = process.env.ACREL_AES_IV;
    if (!keyRaw || !ivRaw) throw new Error('ACREL_AES_KEY or ACREL_AES_IV not set');

    const key = Buffer.from(keyRaw, 'hex');
    const iv = Buffer.from(ivRaw, 'hex');
    const cipherBuf = Buffer.from(base64Cipher, 'base64');

    const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
    let decrypted = decipher.update(cipherBuf, undefined, 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  /*Refresh meter list cache for a project (if meters are added to a gateway or a certain configuration)*/
  async refreshMeterList(projectId = process.env.ACREL_PROJECT_ID || '3763') {
    const token = await this.getAcrelToken();
    const res = await this.axios.post(
      this.ACREL_METER_LIST_URL,
      { keyword: '', projectId, energyId: '1', pageSize: 1000, pageIndex: 1 },
      { headers: { token } },
    );
    if (res?.data && Array.isArray(res.data.data)) {
      for (const m of res.data.data) {
        if (m.meterSn && m.id) {
          await this.redisClient.set(this.METER_KEY_PREFIX + m.meterSn, m.id, 'EX', 60 * 60 * 24);
        }
      }
      return { success: true, count: res.data.data.length };
    }
    return { success: false };
  }
}
