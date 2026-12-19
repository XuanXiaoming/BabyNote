import { all, run, timeStr, todayStr, uid, tx } from './db';
import { toothShort } from '@/lib/data';

/** 按萌出先后（date, time, rowid）重排每颗牙属于“第几颗”，合并同批记录的序号 */
export function renumberBabyTeeth(babyId: string) {
  const rows = all<{ id: string; idx: string; date: string; time: string }>(
    'SELECT id, idx, date, time FROM teeth_records WHERE baby_id = ? ORDER BY date ASC, time ASC, rowid ASC',
    [babyId],
  );
  let n = 0;
  for (const r of rows) {
    let idx: number[] = [];
    try {
      idx = JSON.parse(r.idx || '[]');
    } catch {
      idx = [];
    }
    const start = n + 1;
    const end = n + idx.length;
    const ord = idx.length > 1 ? `${start}-${end}` : String(start);
    n = end;
    run('UPDATE teeth_records SET ord = ? WHERE id = ?', [ord, r.id]);
    const label = idx.length > 1 ? `第 ${ord} 颗（同时）` : `第 ${ord} 颗`;
    run("UPDATE records SET title = ?, detail = ? WHERE ref_id = ? AND type = 'tooth'", [
      label,
      label + ' · ' + idx.map(toothShort).join('、') + ' 开始萌出',
      r.id,
    ]);
  }
}

export function teethOrderLabel(ord: string, count: number) {
  return '第 ' + ord + ' 颗' + (count > 1 ? '（同时）' : '');
}

/** 新增一条萌出记录：写 teeth_records + 时间线记录，返回 { toothId, recordId, order } */
export function addTeeth(babyId: string, idxs: number[]): { toothId: string; recordId: string; ord: string } {
  const sorted = idxs.filter((n) => Number.isInteger(n) && n >= 0 && n < 20).sort((a, b) => a - b);
  if (!sorted.length) throw new Error('请选择要记录的牙位');
  const toothId = uid();
  const recordId = uid();
  const nowT = timeStr();
  const today = todayStr();
  tx(() => {
    run('INSERT INTO teeth_records (id, baby_id, ord, idx, date, time, note) VALUES (?,?,?,?,?,?,?)', [
      toothId,
      babyId,
      '0',
      JSON.stringify(sorted),
      today,
      nowT,
      '',
    ]);
    const names = sorted.map(toothShort);
    const title = sorted.length === 1 ? '出牙 · ' + names[0] : '出牙 · 同时萌出 ' + sorted.length + ' 颗';
    run(
      'INSERT INTO records (id, baby_id, date, time, type, title, detail, art, photo_media_id, ref_id, source, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [recordId, babyId, today, nowT, 'tooth', title, '', 'tooth', null, toothId, '手动', today + ' ' + nowT, today + ' ' + nowT],
    );
    renumberBabyTeeth(babyId);
  });
  const row = all<{ ord: string }>('SELECT ord FROM teeth_records WHERE id = ?', [toothId])[0];
  return { toothId, recordId, ord: row ? row.ord : '' };
}
