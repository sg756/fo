import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DEPOSIT_CHAINS,
  DepositChain,
  DepositRuntime,
  applyDepositRuntime,
  isDepositChainName,
} from './chain.config';

const KEY_SCAN = 'deposit_scan_enabled';
const KEY_SCAN_MS = 'deposit_scan_ms';
const KEY_BAN_MAX = 'deposit_ban_backoff_max_ms';
const KEY_PRIMARY = 'deposit_primary_chain';
const KEY_ENABLED = 'deposit_enabled_chains';

function rpcKey(chain: DepositChain) {
  return `chain_rpc_${chain}`;
}

const CHAINS: DepositChain[] = ['ETH', 'ARB', 'BASE', 'BSC'];

export type DepositChainSettingsView = DepositRuntime & {
  defaults: Record<DepositChain, string>;
};

@Injectable()
export class DepositChainSettingsService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    await this.refresh();
    // 旧库没有这些 key：把当前生效配置（环境变量/默认值）落库一次，之后以后台为准
    await this.ensurePersistedOnce();
  }

  async refresh(): Promise<DepositRuntime> {
    const rows = await this.prisma.systemConfig.findMany({
      where: {
        key: { in: [KEY_SCAN, KEY_SCAN_MS, KEY_BAN_MAX, KEY_PRIMARY, KEY_ENABLED, ...CHAINS.map(rpcKey)] },
      },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const fromDb = map.has(KEY_ENABLED);
    const next = this.compose(map, fromDb);
    applyDepositRuntime(next);
    return next;
  }

  /** 库里还没有「开放链」配置时，把当前运行值写入 system_config（RPC 留空=用公共节点） */
  private async ensurePersistedOnce() {
    const enabledRow = await this.prisma.systemConfig.findUnique({ where: { key: KEY_ENABLED } });
    if (enabledRow) return;
    const runtime = await this.refresh();
    await this.upsert(KEY_SCAN, runtime.scanEnabled ? 'true' : 'false', '充值扫块开关');
    await this.upsert(KEY_SCAN_MS, String(runtime.scanMs), '充值扫块间隔毫秒');
    await this.upsert(KEY_BAN_MAX, String(runtime.banBackoffMaxMs), '充值扫块封禁退避上限毫秒');
    await this.upsert(KEY_PRIMARY, runtime.primary, '充值主链');
    await this.upsert(KEY_ENABLED, runtime.enabled.join(','), '充值开放链');
    for (const chain of CHAINS) {
      // 已有环境变量覆盖的节点一并写入；否则空字符串表示用代码默认公共节点
      const rpc = (runtime.rpc[chain] || '').trim();
      await this.upsert(rpcKey(chain), rpc, `${chain} 充值节点，空则用公共节点`);
    }
    await this.refresh();
  }

  async get(): Promise<DepositChainSettingsView> {
    const runtime = await this.refresh();
    return {
      ...runtime,
      defaults: {
        ETH: DEPOSIT_CHAINS.ETH.defaultRpc,
        ARB: DEPOSIT_CHAINS.ARB.defaultRpc,
        BASE: DEPOSIT_CHAINS.BASE.defaultRpc,
        BSC: DEPOSIT_CHAINS.BSC.defaultRpc,
      },
    };
  }

  async save(input: {
    scanEnabled: boolean;
    scanMs: number;
    banBackoffMaxMs: number;
    primary: string;
    enabled: string[];
    rpc?: Partial<Record<string, string>>;
  }): Promise<DepositChainSettingsView> {
    const enabled = [...new Set(input.enabled.map((s) => s.trim().toUpperCase()).filter(isDepositChainName))];
    if (!enabled.length) throw new BadRequestException('至少开放一条链');
    const primaryRaw = input.primary.trim().toUpperCase();
    if (!isDepositChainName(primaryRaw) || !enabled.includes(primaryRaw)) {
      throw new BadRequestException('主链必须是已开放的链');
    }
    const scanMs = Math.floor(Number(input.scanMs));
    if (!Number.isFinite(scanMs) || scanMs < 30_000 || scanMs > 3_600_000) {
      throw new BadRequestException('扫块间隔需在 30 秒到 1 小时之间');
    }
    const banMax = Math.floor(Number(input.banBackoffMaxMs));
    if (!Number.isFinite(banMax) || banMax < 60_000 || banMax > 24 * 60 * 60_000) {
      throw new BadRequestException('封禁退避上限需在 1 分钟到 24 小时之间');
    }

    const rpc: Partial<Record<DepositChain, string>> = {};
    for (const chain of CHAINS) {
      const raw = (input.rpc?.[chain] || '').trim();
      if (!raw) {
        rpc[chain] = '';
        continue;
      }
      let url: URL;
      try {
        url = new URL(raw);
      } catch {
        throw new BadRequestException(`${chain} 节点地址不是合法网址`);
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new BadRequestException(`${chain} 节点只接受 http 或 https`);
      }
      rpc[chain] = raw;
    }

    await this.upsert(KEY_SCAN, input.scanEnabled ? 'true' : 'false', '充值扫块开关');
    await this.upsert(KEY_SCAN_MS, String(scanMs), '充值扫块间隔毫秒');
    await this.upsert(KEY_BAN_MAX, String(banMax), '充值扫块封禁退避上限毫秒');
    await this.upsert(KEY_PRIMARY, primaryRaw, '充值主链');
    await this.upsert(KEY_ENABLED, enabled.join(','), '充值开放链');
    for (const chain of CHAINS) {
      await this.upsert(rpcKey(chain), rpc[chain] || '', `${chain} 充值节点，空则用公共节点`);
    }
    return this.get();
  }

  private compose(map: Map<string, string>, fromDb: boolean): DepositRuntime {
    const primaryEnv = this.envPrimary();
    const enabledEnv = this.envEnabled(primaryEnv);
    const primary = fromDb ? this.parseChain(map.get(KEY_PRIMARY), primaryEnv) : primaryEnv;
    let enabled = fromDb ? this.parseEnabled(map.get(KEY_ENABLED), enabledEnv) : enabledEnv;
    if (!enabled.includes(primary)) enabled = [primary, ...enabled];

    const scanEnabled = map.has(KEY_SCAN)
      ? map.get(KEY_SCAN)!.toLowerCase() !== 'false'
      : (process.env.DEPOSIT_SCAN_ENABLED || 'true').toLowerCase() !== 'false';
    const scanMs = this.parseMs(map.get(KEY_SCAN_MS), Number(process.env.DEPOSIT_SCAN_MS || 90_000), 30_000, 3_600_000);
    const banBackoffMaxMs = this.parseMs(
      map.get(KEY_BAN_MAX),
      Number(process.env.DEPOSIT_BAN_BACKOFF_MAX_MS || 30 * 60_000),
      60_000,
      24 * 60 * 60_000,
    );
    const rpc: Partial<Record<DepositChain, string>> = {};
    for (const chain of CHAINS) {
      if (map.has(rpcKey(chain))) {
        const db = map.get(rpcKey(chain))?.trim();
        if (db) rpc[chain] = db;
      } else {
        const env = process.env[DEPOSIT_CHAINS[chain].envRpcKey]?.trim();
        if (env) rpc[chain] = env;
      }
    }
    return { scanEnabled, scanMs, banBackoffMaxMs, primary, enabled, rpc, fromDb };
  }

  private envPrimary(): DepositChain {
    const v = (process.env.DEPOSIT_PRIMARY_CHAIN || 'ARB').toUpperCase();
    return isDepositChainName(v) ? v : 'ARB';
  }

  private envEnabled(primary: DepositChain): DepositChain[] {
    const raw = (process.env.DEPOSIT_ENABLED_CHAINS || '').trim();
    if (!raw) return [primary];
    const list = [...new Set(raw.split(',').map((s) => s.trim().toUpperCase()).filter(isDepositChainName))];
    return list.length ? list : [primary];
  }

  private parseChain(raw: string | undefined, fallback: DepositChain): DepositChain {
    const v = (raw || '').trim().toUpperCase();
    return isDepositChainName(v) ? v : fallback;
  }

  private parseEnabled(raw: string | undefined, fallback: DepositChain[]): DepositChain[] {
    const list = [...new Set((raw || '').split(',').map((s) => s.trim().toUpperCase()).filter(isDepositChainName))];
    return list.length ? list : fallback;
  }

  private parseMs(raw: string | undefined, fallback: number, min: number, max: number): number {
    const n = raw != null && raw !== '' ? Number(raw) : fallback;
    if (!Number.isFinite(n)) return Math.min(max, Math.max(min, fallback));
    return Math.min(max, Math.max(min, Math.floor(n)));
  }

  private upsert(key: string, value: string, remark: string) {
    return this.prisma.systemConfig.upsert({
      where: { key },
      create: { key, value, remark },
      update: { value, remark },
    });
  }
}
