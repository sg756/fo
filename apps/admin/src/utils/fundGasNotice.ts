/** 批量补 Gas 结束后给操作者看的结果。有没打出去的，提示稍后再点一次。 */
export function fundGasDoneNotice(done: any): { text: string; kind: 'ok' | 'err'; ms: number } {
  const funded = Number(done?.funded || 0);
  const failed = Number(done?.failed || 0);
  const missed = Number(done?.unqueried || 0);
  const heldBack = Number(done?.heldBack || 0);
  const retry =
    failed > 0 ||
    missed > 0 ||
    heldBack > 0 ||
    /请稍等后再点|Gas 不够|未能补出/.test(String(done?.message || ''));

  let text = String(done?.message || '').trim();
  if (!text) {
    text = `补 Gas 完成：成功补了 ${funded} 笔`;
    if (failed > 0) text += `，失败 ${failed} 笔`;
    if (heldBack > 0) text += `，${heldBack} 笔因补给钱包 Gas 不够未能补出`;
    if (missed > 0) text += `，${missed} 个地址没查到余额`;
    if (retry) text += '。请稍等后再点一次「批量补 Gas」';
  } else if (heldBack > 0 && !/Gas 不够|未能补出|余额不足/.test(text)) {
    text += `。另有 ${heldBack} 笔因补给钱包 Gas 不够未能补出`;
  }

  return { text, kind: retry ? 'err' : 'ok', ms: retry ? 8000 : 5000 };
}
