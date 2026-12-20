import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminApi } from '../api';
import { confirmDialog } from '../components/ConfirmDialog';
import { toast } from '../components/Toast';
import { CopyMonoCell } from '../components/CopyMonoCell';
import { ListLoading } from '../components/ListLoading';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { Pagination } from '../components/Pagination';
import { usePager } from '../hooks/usePager';
import { EXCHANGES, type ExchangeCode } from '../exchanges';
type AccountPick = { value: string; name: string };

const CREATE_KIND_KEY = 'fo.admin.followTemplate.createKind';

function readCreateKind(): 'ratio' | 'ladder' {
  try {
    return localStorage.getItem(CREATE_KIND_KEY) === 'ladder' ? 'ladder' : 'ratio';
  } catch {
    return 'ratio';
  }
}

function writeCreateKind(kind: 'ratio' | 'ladder') {
  try {
    localStorage.setItem(CREATE_KIND_KEY, kind);
  } catch {
    /* 浏览器禁止本地存储时，这次会话里仍按当前选择打开 */
  }
}

function fmtAmt(n: any) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(undefined, { maximumFractionDigits: 8 });
}

function exchangeText(t: any) {
  if (t.allExchanges) return '全部';
  const list = Array.isArray(t.exchanges) ? t.exchanges : [];
  return list.length ? list.join('、') : '—';
}

function accountRows(t: any): { name: string; gid: string }[] {
  return (t.accounts || [])
    .map((a: any) => ({
      name: String(a.accountName || '').trim(),
      gid: String(a.accountGid || '').trim(),
    }))
    .filter((a: { gid: string }) => a.gid);
}

/** 跟单模板管理 */
export function FollowTemplatesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(false);
  const pager = usePager(20);

  const [gidView, setGidView] = useState<{
    title: string;
    rows: { name: string; gid: string; missing: boolean }[];
  } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const formOpenRef = useRef(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [exchanges, setExchanges] = useState<ExchangeCode[]>([]);
  const [allAccounts, setAllAccounts] = useState(false);
  const [picked, setPicked] = useState<AccountPick[]>([]);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountQuery, setAccountQuery] = useState('');
  const [accountOptions, setAccountOptions] = useState<AccountPick[]>([]);
  const [accountsReady, setAccountsReady] = useState(false);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [unitAmount, setUnitAmount] = useState('');
  const [maxPrincipal, setMaxPrincipal] = useState('');
  const [minInvestAmount, setMinInvestAmount] = useState('');
  const [userInvestRatio, setUserInvestRatio] = useState(false);
  const [active, setActive] = useState(true);
  const [isGlobal, setIsGlobal] = useState(false);
  const [firstOrderPct, setFirstOrderPct] = useState('0.5');
  const [maxOpenPct, setMaxOpenPct] = useState('50');
  const [addRules, setAddRules] = useState<string[]>([]);
  const [rulesDraft, setRulesDraft] = useState<string[]>([]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [listTab, setListTab] = useState<'global' | 'custom'>('global');
  const [formKind, setFormKind] = useState<'ratio' | 'ladder'>('ratio');
  const [globalApplied, setGlobalApplied] = useState(false);
  const [ladderAppliedId, setLadderAppliedId] = useState('');
  const [remark, setRemark] = useState('');
  const accountBoxRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await AdminApi.followTemplates();
      const list = Array.isArray(r.items) ? r.items : [];
      setItems(list);
      setGlobalApplied(!!(r as any).globalApplied);
      setLadderAppliedId(String((r as any).ladderTemplateId || ''));
    } catch (e: any) {
      toast(e.message || '加载失败', 'err');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAccountOptions = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const r = await AdminApi.middlewareAccounts();
      const opts = (r.items || [])
        .map((a: any) => ({
          value: String(a.value ?? a.gid ?? '').trim(),
          name: String(a.name ?? '').trim(),
        }))
        .filter((a) => a.value);
      setAccountOptions(opts);
      setAccountsReady(true);
      if (opts.length === 0 && formOpenRef.current) toast('中间件未返回交易账户', 'err');
    } catch (e: any) {
      setAccountsReady(false);
      if (formOpenRef.current) toast(e.message || '拉取交易账户失败', 'err');
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  useEffect(() => {
    formOpenRef.current = formOpen;
  }, [formOpen]);

  useEffect(() => {
    load();
    void loadAccountOptions();
  }, [load, loadAccountOptions]);

  useEffect(() => {
    if (!accountOpen) return;
    function onDoc(e: MouseEvent) {
      if (!accountBoxRef.current?.contains(e.target as Node)) setAccountOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [accountOpen]);

  function resetForm() {
    setEditId(null);
    setName('');
    setExchanges([]);
    setAllAccounts(false);
    setPicked([]);
    setAccountOpen(false);
    setAccountQuery('');
    setUnitAmount('');
    setMaxPrincipal('');
    setMinInvestAmount('');
    setUserInvestRatio(false);
    setActive(true);
    setIsGlobal(false);
    setFirstOrderPct('0.5');
    setMaxOpenPct('50');
    setAddRules([]);
    setRemark('');
  }

  function openCreate(asGlobal: boolean) {
    resetForm();
    const kind = asGlobal ? readCreateKind() : 'ratio';
    setFormKind(kind);
    if (kind === 'ladder') {
      setIsGlobal(false);
      setFirstOrderPct('0.5');
      setMaxOpenPct('50');
    } else {
      setIsGlobal(asGlobal);
      setFirstOrderPct('0');
      setMaxOpenPct('50');
    }
    setFormOpen(true);
    void loadAccountOptions();
  }

  function switchCreateKind(next: 'ratio' | 'ladder') {
    if (editId || next === formKind) return;
    setFormKind(next);
    writeCreateKind(next);
    if (next === 'ladder') {
      setIsGlobal(false);
      setFirstOrderPct((v) => (Number(v) > 0 ? v : '0.5'));
      setMaxOpenPct((v) => (String(v).trim() ? v : '50'));
    } else {
      setIsGlobal(true);
      setFirstOrderPct('0');
      setMaxOpenPct('50');
      setRulesOpen(false);
    }
  }

  function openEdit(t: any) {
    setEditId(t.id);
    setName(t.name || '');
    setExchanges(
      t.allExchanges
        ? [...EXCHANGES]
        : (Array.isArray(t.exchanges) ? t.exchanges : []).filter((x: string) =>
            (EXCHANGES as readonly string[]).includes(x),
          ),
    );
    setAllAccounts(!!t.allAccounts);
    setPicked(
      t.allAccounts
        ? []
        : (t.accounts || [])
            .map((a: any) => ({
              value: String(a.accountGid || '').trim(),
              name: String(a.accountName || '').trim(),
            }))
            .filter((a: AccountPick) => a.value),
    );
    setAccountOpen(false);
    setAccountQuery('');
    setUnitAmount(String(t.unitAmount ?? ''));
    setMaxPrincipal(String(t.maxPrincipal ?? ''));
    setMinInvestAmount(String(t.minInvestAmount ?? ''));
    setUserInvestRatio(!!t.userInvestRatio && !t.isGlobal && t.ruleKind !== 'LADDER');
    setActive(t.active !== false);
    setFormKind(t.ruleKind === 'LADDER' ? 'ladder' : 'ratio');
    setIsGlobal(!!t.isGlobal && t.ruleKind !== 'LADDER');
    setFirstOrderPct(String(t.firstOrderPct ?? 0));
    setMaxOpenPct(String(t.maxOpenPct ?? 50));
    setAddRules(
      (Array.isArray(t.addRules) ? t.addRules : []).map((r: any) =>
        String(r.multiplier ?? r),
      ),
    );
    setRemark(t.remark || '');
    setFormOpen(true);
    void loadAccountOptions();
  }

  function closeForm() {
    if (busy === 'save') return;
    setFormOpen(false);
    setRulesOpen(false);
    resetForm();
  }

  function openRules() {
    setRulesDraft(addRules.map((x) => (Number(x) > 0 ? x : '')));
    setRulesOpen(true);
  }

  function addRuleRow() {
    setRulesDraft((prev) => (prev.length >= 40 ? prev : [...prev, '']));
  }

  function saveRules() {
    const next: string[] = [];
    for (let i = 0; i < rulesDraft.length; i++) {
      const text = rulesDraft[i].trim();
      if (!text) {
        next.push('0');
        continue;
      }
      const n = Number(text);
      if (!Number.isFinite(n) || n <= 0 || n > 100) {
        toast(`首仓金额 No.${i + 1} 的倍率须大于 0 且不超过 100，留空表示这次不补`, 'err');
        return;
      }
      next.push(String(n));
    }
    setAddRules(next);
    setRulesOpen(false);
  }

  const allExchangesOn = EXCHANGES.every((x) => exchanges.includes(x));

  function toggleExchange(ex: ExchangeCode) {
    setExchanges((prev) => (prev.includes(ex) ? prev.filter((x) => x !== ex) : [...prev, ex]));
  }

  function toggleAllExchanges() {
    setExchanges(allExchangesOn ? [] : [...EXCHANGES]);
  }

  function toggleAccount(a: AccountPick) {
    setAllAccounts(false);
    setPicked((prev) => {
      if (prev.some((x) => x.value === a.value)) return prev.filter((x) => x.value !== a.value);
      return [...prev, { value: a.value, name: a.name }];
    });
  }

  function toggleAllAccounts() {
    setAllAccounts((on) => {
      if (!on) setPicked([]);
      return !on;
    });
    setAccountOpen(false);
  }

  async function save() {
    const ua = Number(unitAmount);
    const mp = Number(maxPrincipal);
    const mi = Number(minInvestAmount || 0);
    if (!name.trim()) {
      toast('请填写模板名', 'err');
      return;
    }
    if (exchanges.length === 0) {
      toast('请选择交易所', 'err');
      return;
    }
    if (!allAccounts && picked.length === 0) {
      toast('请选择交易账户，或选择全部账户', 'err');
      return;
    }
    if (!allAccounts) {
      if (!accountsReady) {
        toast('无法核对中间件交易账户，请先刷新账户', 'err');
        return;
      }
      const dead = picked.filter((a) => !accountOptions.some((o) => o.value === a.value));
      if (dead.length) {
        toast(`交易账户已失效：${dead.map((a) => a.name || a.value).join('、')}，请去掉后再保存`, 'err');
        return;
      }
    }
    const ladder = formKind === 'ladder';
    const pct = Number(firstOrderPct);
    if (!ladder) {
      if (!Number.isFinite(ua) || ua < 0) {
        toast('请填写有效的单笔最小金额', 'err');
        return;
      }
      if (!Number.isFinite(mp) || mp <= 0) {
        toast('请填写有效的比例基准本金', 'err');
        return;
      }
      if (!Number.isFinite(mi) || mi <= 0) {
        toast('请填写有效的最少投入总本金', 'err');
        return;
      }
      if (mp > 0 && ua > mp) {
        toast('单笔最小金额不能大于比例基准本金', 'err');
        return;
      }
    } else if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      toast('首仓比例须大于 0 且不超过 100', 'err');
      return;
    }
    const capText = String(maxOpenPct).trim();
    const cap = capText ? Number(capText) : 50;
    if (ladder && (!Number.isFinite(cap) || cap < 0 || cap > 100)) {
      toast('限制开仓百分比须为 0，或大于 0 且不超过 100', 'err');
      return;
    }
    const multipliers = addRules.map((x) => {
      const text = String(x).trim();
      return text ? Number(text) : 0;
    });
    if (ladder && multipliers.some((m) => !Number.isFinite(m) || m < 0 || m > 100)) {
      toast('补仓倍率须大于 0 且不超过 100，留空表示这次不补', 'err');
      return;
    }
    setBusy('save');
    try {
      await AdminApi.saveFollowTemplate({
        id: editId || undefined,
        name: name.trim(),
        allExchanges: false,
        exchanges,
        allAccounts,
        accounts: allAccounts
          ? []
          : picked.map((a) => ({
              accountGid: a.value,
              accountName: a.name || undefined,
            })),
        unitAmount: ladder ? 0 : ua,
        maxPrincipal: ladder ? 0 : mp,
        minInvestAmount: ladder ? 0 : mi,
        userInvestRatio: !ladder && !isGlobal && userInvestRatio,
        active,
        isGlobal: ladder ? false : isGlobal,
        ruleKind: ladder ? 'LADDER' : 'RATIO',
        firstOrderPct: ladder ? pct : 0,
        maxOpenPct: ladder ? cap : 0,
        addRules: ladder ? multipliers.map((multiplier) => ({ multiplier })) : [],
        remark: remark.trim() || undefined,
      });
      if (!editId) {
        setListTab(ladder || isGlobal ? 'global' : 'custom');
        pager.setPage(1);
      }
      toast(editId ? '模板已保存' : '模板已创建', 'ok');
      setFormOpen(false);
      resetForm();
      await load();
    } catch (e: any) {
      toast(e.message || '保存失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function applyGlobal(id: string, label: string) {
    if (
      !(await confirmDialog(
        `将开仓倍数模板「${label}」应用到所有用户？这会取消账户比例模板和用户自选，同一时间只能用一种。`,
      ))
    ) {
      return;
    }
    setBusy(id);
    try {
      await AdminApi.applyGlobalTemplate(id);
      toast('已应用到所有用户', 'ok');
      await load();
    } catch (e: any) {
      toast(e.message || '应用失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function applyLadder(id: string, label: string) {
    if (
      !(await confirmDialog(
        `应用账户比例模板「${label}」？这会取消正在用的开仓倍数模板和用户自选，同一时间只能用一种。`,
      ))
    ) {
      return;
    }
    setBusy(id);
    try {
      await AdminApi.applyLadderTemplate(id);
      toast('已应用账户比例模板，开仓倍数模板已取消', 'ok');
      await load();
    } catch (e: any) {
      toast(e.message || '应用失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function cancelLadder(id: string, label: string) {
    if (!(await confirmDialog(`取消应用账户比例模板「${label}」？取消后不会自动改回开仓倍数模板。`))) return;
    setBusy(id);
    try {
      await AdminApi.cancelLadderTemplate(id);
      toast('已取消账户比例模板', 'ok');
      await load();
    } catch (e: any) {
      toast(e.message || '取消失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function cancelGlobal(id: string, label: string) {
    if (
      !(await confirmDialog(
        `取消应用模板「${label}」？之后用户使用自己的合约模板，没选的需要先在 App 里选择。`,
      ))
    ) {
      return;
    }
    setBusy(id);
    try {
      await AdminApi.cancelGlobalTemplate(id);
      toast('已取消应用', 'ok');
      await load();
    } catch (e: any) {
      toast(e.message || '取消失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDialog(`删除模板「${label}」？`))) return;
    setBusy(id);
    try {
      await AdminApi.deleteFollowTemplate(id);
      toast('已删除', 'ok');
      if (formOpen && editId === id) closeForm();
      await load();
    } catch (e: any) {
      toast(e.message || '删除失败', 'err');
    } finally {
      setBusy('');
    }
  }

  const filtered = useMemo(() => {
    const isLadder = (t: any) => t.ruleKind === 'LADDER';
    if (listTab === 'global') return items.filter((t) => isLadder(t) || !!t.isGlobal);
    return items.filter((t) => !isLadder(t) && !t.isGlobal);
  }, [items, listTab]);

  useEffect(() => {
    pager.setTotal(filtered.length);
  }, [filtered.length]);

  const pageItems = useMemo(
    () => filtered.slice((pager.page - 1) * pager.pageSize, pager.page * pager.pageSize),
    [filtered, pager.page, pager.pageSize],
  );

  function staleRows(t: any) {
    if (!accountsReady || t.allAccounts) return [] as { name: string; gid: string }[];
    const known = new Set(accountOptions.map((a) => a.value));
    return accountRows(t).filter((a) => !known.has(a.gid));
  }

  function accountLabel(t: any) {
    const stale = new Set(staleRows(t).map((a) => a.gid));
    if (t.allAccounts) return '全部账户';
    const names = accountRows(t).map((a) => {
      const label = a.name || a.gid;
      return stale.has(a.gid) ? `${label}（已失效）` : label;
    });
    return names.length ? names.join('、') : '—';
  }

  const visibleAccounts = useMemo(() => {
    const q = accountQuery.trim().toLowerCase();
    const base = accountOptions.slice();
    for (const p of picked) {
      if (!base.some((a) => a.value === p.value)) base.unshift(p);
    }
    if (!q) return base;
    return base.filter(
      (a) => a.name.toLowerCase().includes(q) || a.value.toLowerCase().includes(q),
    );
  }, [accountOptions, picked, accountQuery]);

  return (
    <div className="page-list">
      <div className="card list-loading-wrap">
        <ListLoading show={loading} text="加载中…" />
        <div className="row">
          <h3 style={{ margin: 0, flex: 1 }}>模板列表</h3>
          <button onClick={() => openCreate(false)} disabled={!!busy}>
            创建自定义模板
          </button>
          <button onClick={() => openCreate(true)} disabled={!!busy}>
            创建全局模板
          </button>
          <button className="ghost" onClick={load} disabled={loading}>
            刷新
          </button>
        </div>
        <div className="tabs">
          <button
            type="button"
            className={listTab === 'global' ? 'tab active' : 'tab ghost'}
            onClick={() => {
              setListTab('global');
              pager.setPage(1);
            }}
          >
            全局模板
          </button>
          <button
            type="button"
            className={listTab === 'custom' ? 'tab active' : 'tab ghost'}
            onClick={() => {
              setListTab('custom');
              pager.setPage(1);
            }}
          >
            自定义模板
          </button>
        </div>
        <div className="table-scroll">
          <table className="follow-templates-table">
            <thead>
              <tr>
                <th style={{ width: 100 }}>模板名</th>
                <th style={{ width: 140 }}>交易账户</th>
                <th style={{ width: 140 }}>交易所</th>
                <th style={{ width: 110 }}>单笔最小金额</th>
                <th style={{ width: 120 }}>最少投入总本金</th>
                <th style={{ width: 110 }}>比例基准本金</th>
                <th style={{ width: 72 }}>状态</th>
                <th style={{ width: 120 }}>备注</th>
                <th style={{ width: 150 }}>更新时间</th>
                <th style={{ width: 120 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((t) => {
                const stale = staleRows(t);
                const label = accountLabel(t);
                return (
                <tr key={t.id}>
                  <td title={t.name}>
                    {t.name}
                    {Number(t.firstOrderPct) > 0 ? (
                      <div className="hint">
                        首仓 {fmtAmt(t.firstOrderPct)}% · 补仓 {(t.addRules || []).length} 档
                        {Number(t.maxOpenPct) > 0 ? ` · 限制开仓 ${fmtAmt(t.maxOpenPct)}%` : ''}
                      </div>
                    ) : null}
                    {t.userInvestRatio && !t.isGlobal && t.ruleKind !== 'LADDER' ? (
                      <div className="hint">按用户投入比例</div>
                    ) : null}
                    {t.isGlobal && globalApplied ? (
                      <span className="badge ok" style={{ marginLeft: 6 }}>已应用</span>
                    ) : null}
                    {t.ruleKind === 'LADDER' && ladderAppliedId === t.id ? (
                      <span className="badge ok" style={{ marginLeft: 6 }}>已应用</span>
                    ) : null}
                  </td>
                  <td title={label}>
                    {t.allAccounts || accountRows(t).length === 0 ? (
                      label
                    ) : (
                      <button
                        type="button"
                        className="cell-link"
                        onClick={() =>
                          setGidView({
                            title: t.name || '交易账户',
                            rows: accountRows(t).map((a) => ({
                              ...a,
                              missing: stale.some((s) => s.gid === a.gid),
                            })),
                          })
                        }
                      >
                        {label}
                      </button>
                    )}
                  </td>
                  <td title={exchangeText(t)}>{exchangeText(t)}</td>
                  <td className="mono">{t.ruleKind === 'LADDER' ? '—' : fmtAmt(t.unitAmount)}</td>
                  <td className="mono">{t.ruleKind === 'LADDER' ? '—' : fmtAmt(t.minInvestAmount)}</td>
                  <td className="mono">{t.ruleKind === 'LADDER' ? '—' : fmtAmt(t.maxPrincipal)}</td>
                  <td>
                    {stale.length ? (
                      <span
                        className="badge danger"
                        title={`交易账户已不在中间件：${stale.map((a) => a.name || a.gid).join('、')}`}
                      >
                        失效
                      </span>
                    ) : (
                      <span className={`badge ${t.active ? 'ok' : ''}`}>
                        {t.active ? '启用' : '停用'}
                      </span>
                    )}
                  </td>
                  <td title={t.remark || ''}>{t.remark || '—'}</td>
                  <td>{t.updatedAt ? new Date(t.updatedAt).toLocaleString() : '—'}</td>
                  <td className="ops row" style={{ margin: 0 }}>
                    {t.isGlobal && !globalApplied ? (
                      <button className="ghost" disabled={!!busy} onClick={() => applyGlobal(t.id, t.name)}>
                        应用
                      </button>
                    ) : null}
                    {t.isGlobal && globalApplied ? (
                      <button className="ghost" disabled={!!busy} onClick={() => cancelGlobal(t.id, t.name)}>
                        取消应用
                      </button>
                    ) : null}
                    {t.ruleKind === 'LADDER' && ladderAppliedId !== t.id ? (
                      <button className="ghost" disabled={!!busy} onClick={() => applyLadder(t.id, t.name)}>
                        应用
                      </button>
                    ) : null}
                    {t.ruleKind === 'LADDER' && ladderAppliedId === t.id ? (
                      <button className="ghost" disabled={!!busy} onClick={() => cancelLadder(t.id, t.name)}>
                        取消应用
                      </button>
                    ) : null}
                    <button className="ghost" disabled={!!busy} onClick={() => openEdit(t)}>
                      编辑
                    </button>
                    <button
                      className="ghost"
                      disabled={!!busy}
                      onClick={() => remove(t.id, t.name)}
                    >
                      删除
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && !loading ? (
          <p className="hint list-empty">
            {listTab === 'global' ? '暂无全局模板' : '暂无自定义模板'}
          </p>
        ) : null}
        <Pagination
          total={pager.total}
          page={pager.page}
          pageSize={pager.pageSize}
          pageSizes={[10, 20, 50]}
          disabled={loading}
          onChange={(p, s) => pager.onPageChange(p, s)}
        />
      </div>

      {gidView ? (
        <div className="modal-backdrop" onClick={() => setGidView(null)}>
          <div
            className="modal-panel"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 520 }}
          >
            <div className="modal-head">
              <h3>{gidView.title} · GID</h3>
              <ModalCloseButton onClick={() => setGidView(null)} />
            </div>
            <ul className="tpl-gid-list">
              {gidView.rows.map((a) => (
                <li key={a.gid} className="tpl-gid-row">
                  <div>
                    {a.name || '未命名账户'}
                    {a.missing ? <span className="badge danger" style={{ marginLeft: 8 }}>已失效</span> : null}
                  </div>
                  <CopyMonoCell value={a.gid} label="GID" full />
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {formOpen ? (
        <div className="modal-backdrop" onClick={closeForm}>
          <div
            className={`modal-panel${!editId && (isGlobal || formKind === 'ladder') ? ' tpl-kind-modal' : ''}`}
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 820 }}
          >
            <div className="modal-head">
              <h3>
                {editId
                  ? formKind === 'ladder'
                    ? '编辑账户比例模板'
                    : isGlobal
                      ? '编辑全局模板'
                      : '编辑自定义模板'
                  : formKind === 'ladder'
                    ? '创建账户比例模板'
                    : isGlobal
                      ? '创建全局模板'
                      : '创建自定义模板'}
              </h3>
              <ModalCloseButton onClick={closeForm} disabled={busy === 'save'} />
            </div>

            {!editId && (isGlobal || formKind === 'ladder') ? (
              <div className="tabs" style={{ marginTop: -4 }}>
                <button
                  type="button"
                  className={formKind === 'ratio' ? 'tab active' : 'tab ghost'}
                  onClick={() => switchCreateKind('ratio')}
                >
                  开仓倍数
                </button>
                <button
                  type="button"
                  className={formKind === 'ladder' ? 'tab active' : 'tab ghost'}
                  onClick={() => switchCreateKind('ladder')}
                >
                  账户比例模板
                </button>
              </div>
            ) : null}

            <div className="tpl-form">
            <div className="tpl-form-row">
              <div className="tpl-field">
                <label>模板名</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="如：币安稳健 100U"
                />
              </div>
              <div className="tpl-field">
                <label>备注</label>
                <input
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="可选"
                />
              </div>
            </div>

            <div className="tpl-field">
            <label>交易所</label>
            <div className="tpl-chips">
              <button
                type="button"
                className={`tpl-chip${allExchangesOn ? ' on' : ''}`}
                onClick={toggleAllExchanges}
              >
                全部
              </button>
              {EXCHANGES.map((x) => (
                <button
                  key={x}
                  type="button"
                  className={`tpl-chip${exchanges.includes(x) ? ' on' : ''}`}
                  onClick={() => toggleExchange(x)}
                >
                  {x}
                </button>
              ))}
            </div>
            </div>

            <div className="tpl-field">
            <label>交易账户</label>
            <div className="tpl-scope" ref={accountBoxRef}>
              <div className="row" style={{ marginBottom: 0, gap: 8, alignItems: 'flex-start' }}>
                <div
                  className="tpl-account-box"
                  onClick={() => setAccountOpen(true)}
                  style={{ flex: 1, minWidth: 0 }}
                >
                  {allAccounts ? <span className="tpl-chip on">全部账户</span> : null}
                  {!allAccounts && picked.length === 0 ? (
                    <span className="muted">选择账户</span>
                  ) : null}
                  {!allAccounts
                    ? picked.map((a) => {
                        const stale =
                          accountsReady && !accountOptions.some((o) => o.value === a.value);
                        return (
                        <button
                          key={a.value}
                          type="button"
                          className={`tpl-chip on${stale ? ' stale' : ''}`}
                          title={stale ? `${a.value}\n该账户已不在中间件` : a.value}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleAccount(a);
                          }}
                        >
                          {stale ? `${a.name || a.value} · 已失效` : a.name || a.value}
                        </button>
                        );
                      })
                    : null}
                </div>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => void loadAccountOptions()}
                  disabled={accountsLoading}
                >
                  {accountsLoading ? '拉取中…' : '刷新账户'}
                </button>
              </div>
              {accountOpen ? (
                <div className="tpl-account-pop">
                  <input
                    value={accountQuery}
                    onChange={(e) => setAccountQuery(e.target.value)}
                    placeholder="搜索账户名"
                    autoFocus
                  />
                  <button
                    type="button"
                    className={`tpl-account-item${allAccounts ? ' on' : ''}`}
                    onClick={toggleAllAccounts}
                  >
                    全部账户
                  </button>
                  {visibleAccounts.map((a) => {
                    const on = !allAccounts && picked.some((x) => x.value === a.value);
                    return (
                      <button
                        key={a.value}
                        type="button"
                        className={`tpl-account-item${on ? ' on' : ''}`}
                        onClick={() => toggleAccount(a)}
                      >
                        {a.name || a.value}
                      </button>
                    );
                  })}
                  {!accountsLoading && visibleAccounts.length === 0 ? (
                    <div className="tpl-account-item muted">没有匹配的账户</div>
                  ) : null}
                </div>
              ) : null}
            </div>
            </div>

            {formKind === 'ratio' ? (
            <div className="tpl-form-row three">
              <div className="tpl-field">
                <label>单笔最小金额</label>
                <input
                  value={unitAmount}
                  onChange={(e) => setUnitAmount(e.target.value)}
                  placeholder="每笔最少金额"
                />
              </div>
              <div className="tpl-field">
                <label>最少投入总本金</label>
                <input
                  value={minInvestAmount}
                  onChange={(e) => setMinInvestAmount(e.target.value)}
                  placeholder="须大于 0"
                />
              </div>
              <div className="tpl-field">
                <label>比例基准本金</label>
                <input
                  value={maxPrincipal}
                  onChange={(e) => setMaxPrincipal(e.target.value)}
                  placeholder="开仓倍数的分母"
                />
              </div>
            </div>
            ) : null}

            {formKind === 'ratio' && !isGlobal ? (
              <div className="tpl-checks" style={{ marginTop: 12 }}>
                <label>
                  <input
                    type="checkbox"
                    checked={userInvestRatio}
                    onChange={(e) => setUserInvestRatio(e.target.checked)}
                  />
                  按用户投入比例
                </label>
                <span className="hint">
                  {userInvestRatio
                    ? '开仓倍数 = 用户意向投入 ÷ 比例基准本金。意向投入仍不能少于最少投入总本金。'
                    : '不勾时，开仓倍数 = 最少投入总本金 ÷ 比例基准本金。'}
                </span>
              </div>
            ) : null}

            {formKind === 'ladder' ? (
              <div className="tpl-ladder">
                <div className="tpl-ladder-block">
                  <div className="tpl-inline">
                    <label>首仓占自己账户金额 %</label>
                    <input
                      value={firstOrderPct}
                      onChange={(e) => setFirstOrderPct(e.target.value)}
                      placeholder="0.5"
                    />
                  </div>
                  <p className="hint">没有这方向的仓时，名义金额 = 该用户合约里这一档结算币 × 这个百分比。USDT 永续用 USDT，USDC 永续用 USDC，跟信号的产品码走。平仓按这一档实际开出来的数量平。</p>
                </div>
                <div className="tpl-ladder-block">
                  <div className="tpl-inline">
                    <label>限制开仓 %</label>
                    <input
                      value={maxOpenPct}
                      onChange={(e) => setMaxOpenPct(e.target.value)}
                      placeholder="50"
                    />
                  </div>
                  <p className="hint">超过余额的百分比就不再开仓了，只平仓。</p>
                </div>
                <div className="tpl-ladder-block">
                  <label>补仓倍率</label>
                  <p className="hint">已有仓时按这一档倍率自己算数量，币种和方向跟信号，不跟信号的数量对齐。</p>
                  <button type="button" className="ghost" onClick={openRules}>
                    查看{addRules.length ? `（${addRules.length}）` : ''}
                  </button>
                </div>
              </div>
            ) : null}

            </div>

            <div className="tpl-form-foot">
            <div className="tpl-checks">
              <label>
                <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                启用
              </label>
              <span className="hint">
                {formKind === 'ladder'
                  ? '保存后在「账户比例模板」里点「应用」。应用后会取消开仓倍数模板和用户自选。'
                  : isGlobal
                    ? '全系统只能有一个开仓倍数全局模板。应用后会取消账户比例模板和用户自选。'
                    : userInvestRatio
                      ? '开仓倍数 = 用户意向投入 ÷ 比例基准本金。'
                      : '开仓倍数 = 最少投入总本金 ÷ 比例基准本金。'}
              </span>
            </div>

            <div className="row" style={{ margin: 0 }}>
              <button onClick={save} disabled={busy === 'save'}>
                {busy === 'save'
                  ? '保存中…'
                  : editId
                    ? '保存修改'
                    : formKind === 'ladder'
                      ? '创建账户比例模板'
                      : isGlobal
                        ? '创建全局模板'
                        : '创建自定义模板'}
              </button>
              <button type="button" className="ghost" onClick={closeForm} disabled={busy === 'save'}>
                取消
              </button>
            </div>
            </div>
          </div>
        </div>
      ) : null}

      {formOpen && formKind === 'ladder' && rulesOpen ? (
        <div className="modal-backdrop tpl-rules-mask" onClick={() => setRulesOpen(false)}>
          <div
            className="modal-panel"
            style={{ maxWidth: 640 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h3>补仓规则</h3>
              <ModalCloseButton onClick={() => setRulesOpen(false)} />
            </div>
            <div className="tpl-rules-hint">
              <p className="hint">点 + 增加一行。填写倍率后点保存才写入列表。留空表示这次不补仓。</p>
              <button type="button" className="tpl-plus" title="添加一行" onClick={addRuleRow}>
                +
              </button>
            </div>
            {rulesDraft.length ? (
              <table className="tpl-rules-table">
                <thead>
                  <tr>
                    <th>次序</th>
                    <th>倍率</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {rulesDraft.map((m, i) => (
                    <tr key={i}>
                      <td>首仓金额 No.{i + 1}</td>
                      <td>
                        <input
                          className="tpl-rule-input"
                          value={m}
                          placeholder="留空则不补"
                          onChange={(e) => {
                            const v = e.target.value;
                            setRulesDraft((prev) => prev.map((x, idx) => (idx === i ? v : x)));
                          }}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="tpl-icon-del"
                          title="删除"
                          aria-label="删除"
                          onClick={() => setRulesDraft((prev) => prev.filter((_, idx) => idx !== i))}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              fill="currentColor"
                              d="M9 3.5A1.5 1.5 0 0 1 10.5 2h3A1.5 1.5 0 0 1 15 3.5V4h4.25a.75.75 0 0 1 0 1.5h-.72l-.7 12.15A2.25 2.25 0 0 1 15.59 20H8.41a2.25 2.25 0 0 1-2.24-2.35L5.47 5.5H4.75a.75.75 0 0 1 0-1.5H9v-.5Zm1.5.5h3v-.5h-3V4ZM7 5.5l.68 11.9a.75.75 0 0 0 .75.6h7.14a.75.75 0 0 0 .75-.6L17 5.5H7Zm3.25 2.25a.75.75 0 0 1 .75.75v7a.75.75 0 0 1-1.5 0v-7a.75.75 0 0 1 .75-.75Zm3.5 0a.75.75 0 0 1 .75.75v7a.75.75 0 0 1-1.5 0v-7a.75.75 0 0 1 .75-.75Z"
                            />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="hint">还没有补仓规则。点右上角 + 逐行添加。</p>
            )}
            <div className="row" style={{ marginTop: 14 }}>
              <button type="button" onClick={saveRules}>保存</button>
              <button type="button" className="ghost" onClick={() => setRulesOpen(false)}>
                取消
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
