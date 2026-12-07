import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminApi } from '../api';

function money(n: any) {
  const v = Number(n || 0);
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function Stat({
  label,
  value,
  accent,
  to,
}: {
  label: string;
  value: any;
  accent?: 'green' | 'red' | 'orange';
  to?: string;
}) {
  const color = accent === 'green' ? '#16a34a' : accent === 'red' ? '#dc2626' : accent === 'orange' ? '#d97706' : undefined;
  const body = (
    <>
      <div className="label">{label}</div>
      <div className="value" style={color ? { color } : undefined}>
        {value ?? '—'}
      </div>
    </>
  );
  if (to) {
    return (
      <Link to={to} className="stat stat-link">
        {body}
      </Link>
    );
  }
  return <div className="stat">{body}</div>;
}

export function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');

  const load = () => {
    AdminApi.summary()
      .then(setData)
      .catch((e) => setErr(e.message));
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);

  const n = data?.notifications || {};
  const u = data?.users || {};
  const f = data?.follow || {};
  const funds = data?.funds || {};
  const p = data?.profit || {};
  const tpl = data?.followTemplate;

  return (
    <div className="dashboard-page">
      {err ? <p className="err">{err}</p> : null}

      {tpl && tpl.ready === false ? (
        <div className="dashboard-alert" role="status">
          {tpl.globalCreated
            ? `全局模板「${tpl.globalName || '未命名'}」还没应用，合约信号配置里的「用户自选模板」也没勾选。`
            : '还没有创建并应用全局模板，合约信号配置里的「用户自选模板」也没勾选。'}
          请到
          <Link to="/trade/templates">合约信号模板</Link>
          {tpl.globalCreated ? '点「应用」' : '创建全局模板并点「应用」'}
          ，或到
          <Link to="/trade/config">合约信号配置</Link>
          勾选「用户自选模板」。
        </div>
      ) : null}

      <h3>待办提醒</h3>
      <div className="grid">
        <Stat label="待审核用户" value={n.pendingUsers} accent={n.pendingUsers ? 'orange' : undefined} />
        <Stat label="今日新注册" value={n.todayRegistrations} />
        <Stat
          label="待审提现"
          value={n.pendingWithdraws}
          accent={n.pendingWithdraws ? 'orange' : undefined}
          to="/withdraws?status=PENDING"
        />
        <Stat label="待处理充值" value={n.pendingRecharges} accent={n.pendingRecharges ? 'orange' : undefined} />
        <Stat label="撤单失败" value={n.cancelFailed} accent={n.cancelFailed ? 'red' : undefined} to="/trade/order-logs?status=CANCEL_FAILED" />
      </div>

      <h3>用户</h3>
      <div className="grid">
        <Stat label="用户总数" value={u.total} />
        <Stat label="活跃用户" value={u.active} accent="green" />
        <Stat label="待审核" value={u.pending} />
        <Stat label="已禁用" value={u.disabled} />
        <Stat label="今日新增" value={u.todayNew} />
      </div>

      <h3>合约</h3>
      <div className="grid">
        <Stat label="开启合约用户" value={f.enabled} accent="green" to="/trade/followers?readyOnly=0" />
        <Stat label="今日合约笔数" value={f.todayFollows} />
        <Stat label="累计成交" value={f.filled} accent="green" to="/trade/order-logs?status=FILLED" />
        <Stat label="累计失败" value={f.failed} accent={f.failed ? 'red' : undefined} to="/trade/order-logs?status=FAILED" />
        <Stat label="撤单失败" value={f.cancelFailed} accent={f.cancelFailed ? 'red' : undefined} to="/trade/order-logs?status=CANCEL_FAILED" />
        <Stat label="成交成功率" value={f.successRate != null ? `${f.successRate}%` : '—'} />
      </div>

      <h3>点卡 (USDT)</h3>
      <div className="grid">
        <Stat label="点卡总余额" value={money(funds.pointBalance)} />
        <Stat label="点卡冻结" value={money(funds.pointFrozen)} />
        <Stat label="今日充值点卡" value={money(funds.rechargePointToday)} accent="green" />
        <Stat label="累计充值点卡" value={money(funds.rechargePointTotal)} accent="green" />
        <Stat label="今日消耗点卡" value={money(funds.closeTakeToday)} accent={funds.closeTakeToday ? 'red' : undefined} />
        <Stat label="用户平仓消耗点卡" value={money(funds.closeTakeTotal)} accent={funds.closeTakeTotal ? 'red' : undefined} />
      </div>

      <h3>平仓利润 (USDT)</h3>
      <div className="grid">
        <Stat label="今日用户平仓利润" value={money(p.today)} accent={Number(p.today) >= 0 ? 'green' : 'red'} />
        <Stat label="累计用户平仓利润" value={money(p.total)} accent={Number(p.total) >= 0 ? 'green' : 'red'} />
      </div>

      <h3>分润 (USDT)</h3>
      <div className="grid">
        <Stat label="用户充值分润" value={money(p.commissionUserTotal)} />
        <Stat label="累计已结算提现" value={money(funds.withdrawSettled)} />
        <Stat
          label="平台利润"
          value={money(p.platformProfit)}
          accent={Number(p.platformProfit) >= 0 ? 'green' : 'red'}
        />
      </div>
    </div>
  );
}
