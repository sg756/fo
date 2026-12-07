import { useCallback, useEffect, useState } from 'react';
import { AdminApi } from '../api';
import { DateField } from '../components/DateField';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { Pagination } from '../components/Pagination';
import { ListLoading } from '../components/ListLoading';
import { normalizePaged, usePager } from '../hooks/usePager';

function userLabel(u?: { userNo?: number | null; nickname?: string | null; email?: string } | null) {
  if (!u) return '—';
  const name = u.nickname || u.email || '—';
  return u.userNo != null ? `${name}（#${u.userNo}）` : name;
}

function money(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 8 });
}

function pct(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return `${(n * 100).toLocaleString('en-US', { maximumFractionDigits: 4 })}%`;
}

function displayTxHash(raw?: string | null) {
  if (!raw) return '—';
  const hash = raw.includes(':') ? raw.slice(0, raw.lastIndexOf(':')) : raw;
  if (hash.length <= 18) return hash;
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}

export function RechargeFeesPage() {
  const [nickname, setNickname] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [summary, setSummary] = useState<{ gross: string; fee: string; credited: string } | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const pager = usePager(20);

  const load = useCallback(
    (opts?: { page?: number; pageSize?: number; nickname?: string; from?: string; to?: string }) => {
      const p = opts?.page ?? pager.page;
      const size = opts?.pageSize ?? pager.pageSize;
      const name = opts && 'nickname' in opts ? opts.nickname : nickname;
      const start = opts && 'from' in opts ? opts.from : from;
      const end = opts && 'to' in opts ? opts.to : to;
      setErr('');
      setLoading(true);
      AdminApi.depositFees({
        nickname: name?.trim() || undefined,
        from: start || undefined,
        to: end || undefined,
        skip: (p - 1) * size,
        take: size,
      })
        .then((r) => {
          const { items: list, total } = normalizePaged(r);
          setItems(list);
          setSummary(r.summary ?? null);
          pager.setTotal(total);
        })
        .catch((e) => setErr(e.message))
        .finally(() => setLoading(false));
    },
    [nickname, from, to, pager.page, pager.pageSize],
  );

  useEffect(() => {
    load({ page: 1 });
    // 只在进入页面时拉一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function search() {
    pager.goFirst();
    load({ page: 1 });
  }

  function resetFilters() {
    setNickname('');
    setFrom('');
    setTo('');
    pager.goFirst();
    load({ page: 1, nickname: '', from: '', to: '' });
  }

  function onPageChange(nextPage: number, nextSize: number) {
    pager.onPageChange(nextPage, nextSize);
    load({ page: nextPage, pageSize: nextSize });
  }

  return (
    <div className="page-list">
      {err ? <p className="err">{err}</p> : null}

      <div className="card">
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="用户昵称，空为全部"
            style={{ width: 200 }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') search();
            }}
          />
          <label style={{ margin: 0, whiteSpace: 'nowrap' }}>入账时间</label>
          <DateField value={from} onChange={setFrom} />
          <span style={{ opacity: 0.6 }}>至</span>
          <DateField value={to} onChange={setTo} />
          <button onClick={search} disabled={loading}>
            {loading ? '查询中…' : '查询'}
          </button>
          <button className="ghost" onClick={resetFilters} disabled={loading}>
            重置
          </button>
        </div>
      </div>

      <div className="card list-loading-wrap">
        <ListLoading show={loading} text="查询中…" />
        <table>
          <thead>
            <tr>
              <th>入账时间</th>
              <th>用户 ID</th>
              <th>昵称</th>
              <th>链</th>
              <th>币种</th>
              <th>充值金额</th>
              <th>手续费比例</th>
              <th>手续费</th>
              <th>实际到账</th>
              <th>充值单</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && !loading ? (
              <tr>
                <td colSpan={10} style={{ textAlign: 'center', padding: 32, color: 'var(--muted)' }}>
                  暂无手续费记录
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr key={row.id}>
                  <td className="nowrap">{new Date(row.createdAt).toLocaleString()}</td>
                  <td className="mono">{row.user?.userNo ?? '—'}</td>
                  <td>{row.user?.nickname || row.user?.email || '—'}</td>
                  <td>{row.chain}</td>
                  <td>{row.tokenSymbol}</td>
                  <td className="mono">{money(row.grossAmount)}</td>
                  <td>{pct(row.feeRate)}</td>
                  <td className="mono">{money(row.feeAmount)}</td>
                  <td className="mono">{money(row.creditedAmount)}</td>
                  <td>
                    <button type="button" className="ghost" onClick={() => setDetail(row)}>
                      查看充值
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <div className="list-footer">
          <div className="list-summary">
            <span className="sum-item">
              充值金额 <span className="sum-val">{summary ? money(summary.gross) : '—'}</span>
            </span>
            <span className="sum-item">
              手续费 <span className="sum-val">{summary ? money(summary.fee) : '—'}</span>
            </span>
            <span className="sum-item">
              实际到账 <span className="sum-val">{summary ? money(summary.credited) : '—'}</span>
            </span>
          </div>
          <Pagination
            total={pager.total}
            page={pager.page}
            pageSize={pager.pageSize}
            pageSizes={[10, 20, 50, 100]}
            disabled={loading}
            onChange={onPageChange}
          />
        </div>
      </div>

      {detail ? (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal-panel" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>对应充值</h3>
              <ModalCloseButton onClick={() => setDetail(null)} />
            </div>
            <div className="float-kv">
              <span className="k">用户</span>
              <span className="v">{userLabel(detail.user)}</span>
              <span className="k">充值单号</span>
              <span className="v mono">{detail.rechargeOrder?.id || detail.rechargeOrderId}</span>
              <span className="k">交易哈希</span>
              <span className="v mono" title={detail.rechargeOrder?.txHash || ''}>
                {detail.rechargeOrder?.txHash || '—'}
              </span>
              <span className="k">展示哈希</span>
              <span className="v mono">{displayTxHash(detail.rechargeOrder?.txHash)}</span>
              <span className="k">状态</span>
              <span className="v">{detail.rechargeOrder?.status || '—'}</span>
              <span className="k">链 / 币种</span>
              <span className="v">
                {detail.rechargeOrder?.chain || detail.chain} / {detail.rechargeOrder?.tokenSymbol || detail.tokenSymbol}
              </span>
              <span className="k">收款地址</span>
              <span className="v mono">{detail.rechargeOrder?.wallet?.address || '—'}</span>
              <span className="k">充值金额</span>
              <span className="v mono">{money(detail.grossAmount)}</span>
              <span className="k">手续费</span>
              <span className="v mono">
                {money(detail.feeAmount)}（{pct(detail.feeRate)}）
              </span>
              <span className="k">实际到账</span>
              <span className="v mono">{money(detail.creditedAmount)}</span>
              <span className="k">入账时间</span>
              <span className="v">{new Date(detail.createdAt).toLocaleString()}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
