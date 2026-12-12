/**
 * EVM 充值链配置
 * 一期默认只启用主链 ARB（低手续费）；完整链表保留便于扩展。
 *
 * 环境变量:
 * - DEPOSIT_PRIMARY_CHAIN=ARB|BASE|ETH|BSC  （注册默认建哪条）
 * - DEPOSIT_ENABLED_CHAINS=ARB              （逗号分隔；空则仅主链）
 *   加 BSC 示例: DEPOSIT_ENABLED_CHAINS=ARB,BSC
 * - DEPOSIT_SCAN_MS=90000               （正常扫块间隔，默认 90s）
 * - DEPOSIT_BAN_BACKOFF_MS              （可选：无响应头时 RPC 兜底）
 * - DEPOSIT_BAN_BACKOFF_MAX_MS=1800000  （退避上限，默认 30min）
 * - DEPOSIT_MAX_CATCHUP_BLOCKS=20000    （落后更多则跳过，不补历史）
 * - CHAIN_BSC_RPC：默认 rpc-bnb.blockmachine.io（免费约 60 次/分钟，追块会限流）。
 *   bsc.publicnode.com 只保留约最近 1 小时日志，getLogs 会 403。
 *   1rpc.io/bnb 单次最多 50 块，且没有稍早的区块头。
 */

export type DepositChain = 'ETH' | 'ARB' | 'BASE' | 'BSC';

export type ChainConfig = {
  chain: DepositChain;
  name: string;
  /** USDT 合约地址 */
  usdt: string;
  /** USDT 精度 */
  decimals: number;
  /** 支付 Gas 的原生币。ARB/BASE/ETH 为 ETH，BSC 为 BNB */
  nativeSymbol: string;
  /** 默认公共 RPC (生产请换成自己的) */
  defaultRpc: string;
  /** 单次 eth_getLogs 块跨度。BSC 上 USDT 转账很密，公共节点大约 2 万条或 50MB 就拒绝。 */
  maxLogSpan?: number;
  /** 入账所需确认数 */
  confirmations: number;
  envRpcKey: string;
  chainId: number;
};

export const DEPOSIT_CHAINS: Record<DepositChain, ChainConfig> = {
  ARB: {
    chain: 'ARB',
    name: 'Arbitrum One',
    usdt: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
    decimals: 6,
    nativeSymbol: 'ETH',
    defaultRpc: 'https://arb1.arbitrum.io/rpc',
    confirmations: 12,
    envRpcKey: 'CHAIN_ARB_RPC',
    chainId: 42161,
  },
  BASE: {
    chain: 'BASE',
    name: 'Base',
    usdt: '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2',
    decimals: 6,
    nativeSymbol: 'ETH',
    defaultRpc: 'https://mainnet.base.org',
    confirmations: 12,
    envRpcKey: 'CHAIN_BASE_RPC',
    chainId: 8453,
  },
  ETH: {
    chain: 'ETH',
    name: 'Ethereum',
    usdt: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    decimals: 6,
    nativeSymbol: 'ETH',
    defaultRpc: 'https://ethereum.publicnode.com',
    confirmations: 12,
    envRpcKey: 'CHAIN_ETH_RPC',
    chainId: 1,
  },
  BSC: {
    chain: 'BSC',
    name: 'BNB Smart Chain',
    usdt: '0x55d398326f99059fF775485246999027B3197955',
    decimals: 18,
    nativeSymbol: 'BNB',
    defaultRpc: 'https://rpc-bnb.blockmachine.io',
    maxLogSpan: 120,
    confirmations: 15,
    envRpcKey: 'CHAIN_BSC_RPC',
    chainId: 56,
  },
};

export const NATIVE_GAS_SYMBOLS = ['ETH', 'BNB'] as const;

export function isNativeGasSymbol(symbol: string): boolean {
  return (NATIVE_GAS_SYMBOLS as readonly string[]).includes(symbol.toUpperCase());
}

/** ERC20 Transfer(address,address,uint256) */
export const TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

export type DepositRuntime = {
  scanEnabled: boolean;
  scanMs: number;
  banBackoffMaxMs: number;
  primary: DepositChain;
  enabled: DepositChain[];
  /** 空字符串表示用代码里的公共节点 */
  rpc: Partial<Record<DepositChain, string>>;
  /** 库里已经有链配置。没有时仍读环境变量。 */
  fromDb: boolean;
};

let runtime: DepositRuntime | null = null;

export function applyDepositRuntime(next: DepositRuntime | null) {
  runtime = next;
}

export function getDepositRuntime(): DepositRuntime | null {
  return runtime;
}

const ALL_DEPOSIT_CHAINS: DepositChain[] = ['ETH', 'ARB', 'BASE', 'BSC'];

export function isDepositChainName(v: string): v is DepositChain {
  return (ALL_DEPOSIT_CHAINS as string[]).includes(v);
}

function envPrimary(): DepositChain {
  const v = (process.env.DEPOSIT_PRIMARY_CHAIN || 'ARB').toUpperCase();
  if (isDepositChainName(v)) return v;
  return 'ARB';
}

function envEnabled(): DepositChain[] {
  const raw = (process.env.DEPOSIT_ENABLED_CHAINS || '').trim();
  const primary = envPrimary();
  if (!raw) return [primary];
  const list = raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(isDepositChainName);
  const uniq = [...new Set(list)];
  return uniq.length ? uniq : [primary];
}

export function getRpcUrl(cfg: ChainConfig): string {
  const custom = runtime?.rpc[cfg.chain]?.trim();
  if (custom) return custom;
  // 后台保存过之后，空节点表示用公共节点，不再回退到环境变量
  if (runtime?.fromDb) return cfg.defaultRpc;
  return process.env[cfg.envRpcKey] || cfg.defaultRpc;
}

/** 已废弃：平台不再设最低充值门槛；交易所侧最小提币额由用户自行注意 */
export function getMinDepositAmount(): number {
  return 0;
}

export function isScanEnabled(): boolean {
  if (runtime) return runtime.scanEnabled;
  return (process.env.DEPOSIT_SCAN_ENABLED || 'true').toLowerCase() !== 'false';
}

export function getDepositScanMs(): number {
  const n = runtime?.scanMs ?? Number(process.env.DEPOSIT_SCAN_MS || 90_000);
  if (!Number.isFinite(n)) return 90_000;
  return Math.max(30_000, Math.floor(n));
}

export function getDepositBanBackoffMaxMs(): number {
  const n = runtime?.banBackoffMaxMs ?? Number(process.env.DEPOSIT_BAN_BACKOFF_MAX_MS || 30 * 60_000);
  if (!Number.isFinite(n) || n < 1000) return 30 * 60_000;
  return Math.floor(n);
}

export function getPrimaryChain(): DepositChain {
  return runtime?.primary ?? envPrimary();
}

/** 当前对外开放的充值/扫描链（默认仅主链，便于以后加网） */
export function getEnabledDepositChains(): DepositChain[] {
  if (runtime?.enabled.length) return runtime.enabled;
  return envEnabled();
}

export function isDepositChainEnabled(chain: string): boolean {
  const c = chain.toUpperCase();
  return getEnabledDepositChains().some((x) => x === c);
}

/** 解析用户请求的链：未启用则回落到主链 */
export function resolveDepositChain(chain?: string): DepositChain {
  const primary = getPrimaryChain();
  if (!chain?.trim()) return primary;
  const c = chain.trim().toUpperCase();
  if (isDepositChainName(c) && isDepositChainEnabled(c)) return c;
  return primary;
}

export function depositNetworkOptions() {
  return getEnabledDepositChains().map((chain) => ({
    chain,
    name: DEPOSIT_CHAINS[chain].name,
    label: `USDT · ${DEPOSIT_CHAINS[chain].name}`,
    token: 'USDT' as const,
    nativeSymbol: DEPOSIT_CHAINS[chain].nativeSymbol,
  }));
}
