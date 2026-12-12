import { useCallback, useEffect, useState } from 'react';
import { AdminApi } from '../api';
import { toast } from '../components/Toast';

const CHAINS = [
  { id: 'ARB', name: 'Arbitrum' },
  { id: 'BSC', name: 'BNB Smart Chain' },
  { id: 'ETH', name: 'Ethereum' },
  { id: 'BASE', name: 'Base' },
] as const;

type ChainId = (typeof CHAINS)[number]['id'];

type Settings = {
  scanEnabled: boolean;
  scanMs: number;
  banBackoffMaxMs: number;
  primary: ChainId;
  enabled: ChainId[];
  rpc: Partial<Record<ChainId, string>>;
  defaults: Record<ChainId, string>;
  fromDb: boolean;
};

export function ChainManagePage() {
  const [form, setForm] = useState<Settings | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr('');
    try {
      const s = await AdminApi.depositChainSettings();
      setForm({
        scanEnabled: !!s.scanEnabled,
        scanMs: Number(s.scanMs) || 90_000,
        banBackoffMaxMs: Number(s.banBackoffMaxMs) || 30 * 60_000,
        primary: (s.primary as ChainId) || 'ARB',
        enabled: (Array.isArray(s.enabled) ? s.enabled : []) as ChainId[],
        rpc: s.rpc || {},
        defaults: s.defaults,
        fromDb: !!s.fromDb,
      });
    } catch (e: any) {
      setErr(e.message || '加载失败');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function toggle(id: ChainId) {
    setForm((prev) => {
      if (!prev) return prev;
      const on = prev.enabled.includes(id);
      const enabled = on ? prev.enabled.filter((x) => x !== id) : [...prev.enabled, id];
      let primary = prev.primary;
      if (!enabled.includes(primary)) primary = enabled[0] || prev.primary;
      return { ...prev, enabled, primary };
    });
  }

  async function save() {
    if (!form) return;
    if (!form.enabled.length) {
      toast('至少开放一条链', 'err');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const saved = await AdminApi.saveDepositChainSettings({
        scanEnabled: form.scanEnabled,
        scanMs: Math.round(Number(form.scanMs)),
        banBackoffMaxMs: Math.round(Number(form.banBackoffMaxMs)),
        primary: form.primary,
        enabled: form.enabled,
        rpc: Object.fromEntries(CHAINS.map((c) => [c.id, (form.rpc[c.id] || '').trim()])),
      });
      setForm({
        scanEnabled: !!saved.scanEnabled,
        scanMs: Number(saved.scanMs) || 90_000,
        banBackoffMaxMs: Number(saved.banBackoffMaxMs) || 30 * 60_000,
        primary: saved.primary as ChainId,
        enabled: saved.enabled as ChainId[],
        rpc: saved.rpc || {},
        defaults: saved.defaults,
        fromDb: !!saved.fromDb,
      });
      toast('已保存，下一轮扫块按新配置跑');
    } catch (e: any) {
      setErr(e.message || '保存失败');
    } finally {
      setBusy(false);
    }
  }

  if (!form) {
    return (
      <div className="page-list">
        {err ? <p className="err">{err}</p> : <p className="hint">加载中…</p>}
      </div>
    );
  }

  const scanSec = Math.round(form.scanMs / 1000);
  const banMin = Math.round(form.banBackoffMaxMs / 60_000);

  return (
    <div className="page-list">
      {err ? <p className="err">{err}</p> : null}

      <div className="card" style={{ marginBottom: 12 }}>
        <h3 className="page-title-with-help" style={{ marginTop: 0 }}>
          开放的链
          <span
            className="help-tip"
            tabIndex={0}
            aria-label="说明"
            data-tip="勾选开放哪些链，并指定主链。可以只开一条，也可以几条同时开。保存后立刻给老用户补齐新链地址，扫块、归集跟着变，不用重启。关掉的链不再扫新块，已有地址和历史充值还在。节点留空就用公共节点。用户提现地址目前仍只支持 Arbitrum。"
          >
            ?
          </span>
        </h3>
        <div className="row" style={{ flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
          {CHAINS.map((c) => (
            <label key={c.id} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={form.enabled.includes(c.id)} onChange={() => toggle(c.id)} />
              {c.name}（{c.id}）
            </label>
          ))}
        </div>
        <div className="row" style={{ marginTop: 12, gap: 8, alignItems: 'center' }}>
          <label>主链</label>
          <select
            value={form.enabled.includes(form.primary) ? form.primary : form.enabled[0] || ''}
            onChange={(e) => setForm({ ...form, primary: e.target.value as ChainId })}
            style={{ width: 'auto', minWidth: 160, maxWidth: 220 }}
          >
            {CHAINS.filter((c) => form.enabled.includes(c.id)).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <span className="hint" style={{ margin: 0 }}>
            注册时按主链自动建充值地址；用户之后仍可在开放的链里选网充值。
          </span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <h3>扫块</h3>
        <div className="row" style={{ flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={form.scanEnabled}
              onChange={(e) => setForm({ ...form, scanEnabled: e.target.checked })}
            />
            开启扫块
          </label>
          <label>间隔（秒）</label>
          <input
            type="number"
            min={30}
            max={3600}
            value={scanSec}
            style={{ width: 100 }}
            onChange={(e) => setForm({ ...form, scanMs: Math.max(0, Number(e.target.value) || 0) * 1000 })}
          />
          <label>封禁后最长等待（分钟）</label>
          <input
            type="number"
            min={1}
            max={1440}
            value={banMin}
            style={{ width: 100 }}
            onChange={(e) =>
              setForm({ ...form, banBackoffMaxMs: Math.max(0, Number(e.target.value) || 0) * 60_000 })
            }
          />
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <h3>节点地址</h3>
        <p className="hint">
          灰色占位是系统默认公共节点，留空即用它们，一般不用改。只有要换成自己的/付费节点时才填写；填了就只走你填的地址。
        </p>
        {CHAINS.map((c) => (
          <div key={c.id} className="row" style={{ gap: 8, alignItems: 'center', marginTop: 8 }}>
            <label style={{ width: 140 }}>{c.name}</label>
            <input
              value={form.rpc[c.id] || ''}
              placeholder={form.defaults[c.id] || ''}
              onChange={(e) => setForm({ ...form, rpc: { ...form.rpc, [c.id]: e.target.value } })}
              style={{ flex: 1, minWidth: 280 }}
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => void save()}
        style={{ alignSelf: 'center', width: 'auto', minWidth: 264 }}
      >
        {busy ? '保存中…' : '保存'}
      </button>
    </div>
  );
}
