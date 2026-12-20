import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminApi } from '../api';
import { ListLoading } from '../components/ListLoading';
import { Pagination } from '../components/Pagination';
import { SearchSelect } from '../components/SearchSelect';
import { normalizePaged, usePager } from '../hooks/usePager';
import {
  useUserOptions,
  USER_FILTER_PLACEHOLDER,
  USER_FILTER_EMPTY_HINT,
} from '../hooks/useSearchFilterOptions';

import { EXCHANGES } from '../exchanges';

type ReadyFilter = 'ready' | 'blocked' | 'all';

function readyFilterFromUrl(params: URLSearchParams): ReadyFilter {
  const ready = String(params.get('ready') || '').trim().toLowerCase();
  if (ready === 'blocked' || ready === 'no') return 'blocked';
  if (ready === 'all') return 'all';
  if (ready === 'ready' || ready === '1') return 'ready';
  const legacy = String(params.get('readyOnly') ?? '').trim().toLowerCase();
  if (legacy === '0' || legacy === 'false' || legacy === 'no') return 'all';
  return 'ready';
}

function fmtRatio(r: number | null | undefined) {
  if (r == null || !Number.isFinite(r)) return '—';
  return `×${r.toFixed(4)}`;
}

function fmtAmt(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return '—';
  return String(v);
}

/** 满足 / 接近自动跟单条件的用户 */
export function FollowersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlReady = readyFilterFromUrl(searchParams);
  const [rows, setRows] = useState<any[]>([]);
  const [openMin, setOpenMin] = useState(0);
  const [exchange, setExchange] = useState('');
  const [ready, setReady] = useState<ReadyFilter>(urlReady);
  const [userText, setUserText] = useState('');
  const [userId, setUserId] = useState('');
  const [applied, setApplied] = useState({
    exchange: '',
    ready: urlReady,
    q: '',
    userId: '',
  });
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const pager = usePager(20);
  const userOpts = useUserOptions(userText, userId);
  const pagerRef = useRef({ page: 1, size: 20 });
  pagerRef.current = { page: pager.page, size: pager.pageSize };

  const load = useCallback(
    async (opts?: { page?: number; pageSize?: number }) => {
      const p = opts?.page ?? pagerRef.current.page;
      const size = opts?.pageSize ?? pagerRef.current.size;
      setLoading(true);
      setErr('');
      try {
        const res = await AdminApi.followers({
          exchange: applied.exchange || undefined,
          ready: applied.ready,
          q: !applied.userId && applied.q ? applied.q : undefined,
          userId: applied.userId || undefined,
          skip: (p - 1) * size,
          take: size,
        });
        const { items, total } = normalizePaged(res);
        setRows(items);
        setOpenMin(res.openMinPointBalance ?? 0);
        pager.setTotal(total);
      } catch (e: any) {
        setErr(e.message);
        setRows([]);
        pager.setTotal(0);
      } finally {
        setLoading(false);
      }
    },
    [applied],
  );

  useEffect(() => {
    pager.goFirst();
    void load({ page: 1 });
  }, [load]);

  useEffect(() => {
    const next = readyFilterFromUrl(searchParams);
    setReady(next);
    setApplied((prev) => (prev.ready === next ? prev : { ...prev, ready: next }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.get('ready'), searchParams.get('readyOnly')]);

  function writeReadyParam(next: ReadyFilter) {
    const p = new URLSearchParams(searchParams);
    p.delete('readyOnly');
    if (next === 'ready') p.delete('ready');
    else p.set('ready', next);
    setSearchParams(p, { replace: true });
  }

  function search() {
    writeReadyParam(ready);
    pager.goFirst();
    setApplied({
      exchange,
      ready,
      q: userText.trim(),
      userId,
    });
  }

  function resetFilters() {
    writeReadyParam('ready');
    setExchange('');
    setReady('ready');
    setUserText('');
    setUserId('');
    pager.goFirst();
    setApplied({ exchange: '', ready: 'ready', q: '', userId: '' });
  }

  return (
    <div className="page-list">
      <p className="hint">
        按用户、交易所一行。条件下拉选可自动跟单（已审核、已开始交易、已绑 Key、已选模板）、不可自动跟单，或全部。状态列写明缺什么。开仓倍数
        默认 = 模板最少投入总本金 ÷ 基准本金。自定义模板勾了按用户投入比例时，改用该用户意向投入 ÷ 基准本金。开仓另需点卡 ≥ {openMin || 0}。
      </p>
      {err ? <p className="err">{err}</p> : null}

      <div className="card">
        <div className="row" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <label style={{ margin: 0, whiteSpace: 'nowrap' }}>用户</label>
          <SearchSelect
            text={userText}
            onTextChange={setUserText}
            value={userId}
            onSelect={(o) => setUserId(o?.value || '')}
            options={userOpts.options}
            loading={userOpts.loading}
            remote
            placeholder={USER_FILTER_PLACEHOLDER}
            width={200}
            emptyHint={USER_FILTER_EMPTY_HINT}
          />
          <label style={{ margin: 0, whiteSpace: 'nowrap' }}>交易所</label>
          <select value={exchange} onChange={(e) => setExchange(e.target.value)}>
            <option value="">全部交易所</option>
            {EXCHANGES.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          <label style={{ margin: 0, whiteSpace: 'nowrap' }}>条件</label>
          <select
            value={ready}
            onChange={(e) => {
              const next = e.target.value as ReadyFilter;
              setReady(next);
              writeReadyParam(next);
              pager.goFirst();
              setApplied((prev) => ({ ...prev, ready: next }));
            }}
          >
            <option value="ready">可自动跟单</option>
            <option value="blocked">不可自动跟单</option>
            <option value="all">全部</option>
          </select>
          <button onClick={search} disabled={loading}>
            {loading ? '查询中…' : '查询'}
          </button>
          <button className="ghost" onClick={resetFilters} disabled={loading}>
            重置
          </button>
          <button className="ghost" onClick={() => load()} disabled={loading}>
            刷新
          </button>
        </div>
      </div>

      <div className="card list-loading-wrap">
        <ListLoading show={loading} text="查询中…" />
        <div className="table-scroll">
          <table className="followers-list-table">
            <thead>
              <tr>
                <th style={{ width: 72 }}>用户ID</th>
                <th style={{ width: 100 }}>账号</th>
                <th style={{ width: 180 }}>邮箱</th>
                <th style={{ width: 88 }}>交易所</th>
                <th style={{ width: 140 }}>所选模板</th>
                <th style={{ width: 96 }}>投入本金</th>
                <th style={{ width: 96 }}>基准本金</th>
                <th style={{ width: 88 }}>开仓比例</th>
                <th style={{ width: 88 }}>点卡</th>
                <th style={{ width: 110 }}>开仓</th>
                <th style={{ width: 160 }}>状态</th>
                <th style={{ width: 160 }}>开启时间</th>
                <th style={{ width: 160 }} title="用户最近保存模板的时间">
                  数据更新时间
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.userId}-${r.exchange}`}>
                  <td style={{ fontFamily: 'monospace' }}>
                    {r.userNo != null ? `#${r.userNo}` : '—'}
                  </td>
                  <td>{r.nickname || '—'}</td>
                  <td>{r.email || '—'}</td>
                  <td>{r.exchange}</td>
                  <td>
                    {r.templateName || '—'}
                    {r.templateAccountName ? (
                      <div className="hint" style={{ margin: 0, fontSize: 11 }}>
                        {r.templateAccountName}
                      </div>
                    ) : null}
                  </td>
                  <td style={{ fontFamily: 'monospace' }}>{fmtAmt(r.investAmount)}</td>
                  <td style={{ fontFamily: 'monospace' }}>{fmtAmt(r.maxPrincipal)}</td>
                  <td style={{ fontFamily: 'monospace' }}>{fmtRatio(r.openRatio)}</td>
                  <td style={{ fontFamily: 'monospace' }}>{fmtAmt(r.pointBalance)}</td>
                  <td>
                    <span className={`badge ${r.canOpen ? 'ok' : 'danger'}`}>
                      {r.canOpen ? '可开仓' : '仅平仓/不可'}
                    </span>
                  </td>
                  <td>
                    {r.ready ? (
                      <span className="badge ok">可跟单</span>
                    ) : (
                      <span className="badge danger" title={(r.blockers || []).join('；')}>
                        {(r.blockers || []).join('；') || '未就绪'}
                      </span>
                    )}
                  </td>
                  <td>
                    {r.followStartedAt ? new Date(r.followStartedAt).toLocaleString() : '—'}
                  </td>
                  <td>
                    {r.investUpdatedAt ? new Date(r.investUpdatedAt).toLocaleString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && !loading ? (
          <p className="hint list-empty">暂无符合条件的跟单用户</p>
        ) : null}
        <Pagination
          total={pager.total}
          page={pager.page}
          pageSize={pager.pageSize}
          pageSizes={[10, 20, 50, 100]}
          disabled={loading}
          onChange={(p, s) => {
            pager.onPageChange(p, s);
            void load({ page: p, pageSize: s });
          }}
        />
      </div>
    </div>
  );
}
