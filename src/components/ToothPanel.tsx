'use client';

import { useState } from 'react';
import { Icon, Art } from './Icon';
import {
  TODAY,
  toothCountOf,
  toothErupted,
  toothFull,
  toothKind,
  toothOrderLabel,
  toothPos,
  toothShort,
  toothWhen,
  type BabyCommon,
  type ToastKind,
} from '@/lib/data';

interface ToothPanelProps {
  baby: BabyCommon;
  sel: number[];
  onSelChange: (sel: number[]) => void;
  menuId: string | null;
  onMenuChange: (id: string | null) => void;
  onAdd: (idxs: number[]) => void | Promise<void>;
  onDelete: (id: string) => void;
  onDateChange: (id: string, date: string) => void;
  toast: (msg: string, kind?: ToastKind) => void;
  /** split = 桌面端左右分栏；stack = 手机端上下排列 */
  layout?: 'split' | 'stack';
  /** 点击已长出的牙：桌面端可再次点击收起菜单，手机端总是打开 */
  toggleErupted?: boolean;
  /** 只读展示（统计页「牙齿成长」小组件）：不显示选择 / 记录操作，只展示 20 颗牙的状态 */
  readOnly?: boolean;
}

/** 出牙位置图：20 颗乳牙圆形牙弓 + 萌出记录（桌面端与手机端共用同一套牙位与交互） */
export function ToothPanel({
  baby,
  sel,
  onSelChange,
  menuId,
  onMenuChange,
  onAdd,
  onDelete,
  onDateChange,
  toast,
  layout = 'split',
  toggleErupted = false,
  readOnly = false,
}: ToothPanelProps) {
  const [busy, setBusy] = useState(false);
  const map = toothErupted(baby.teethRecords);
  const total = toothCountOf(baby);
  const recs = baby.teethRecords.slice().sort((x, y) => ((x.date + x.time) < (y.date + y.time) ? 1 : -1));

  const onToothClick = (idx: number) => {
    if (readOnly || busy) return;
    const rec = map[idx];
    if (rec) {
      if (toggleErupted) onMenuChange(menuId === rec.id ? null : rec.id);
      else onMenuChange(rec.id);
      return;
    }
    /* 未长出：点一下选中，再点一下取消选中 */
    const at = sel.indexOf(idx);
    onSelChange(at === -1 ? [...sel, idx] : sel.filter((i) => i !== idx));
    onMenuChange(null);
  };

  const onAddSel = async () => {
    if (!sel.length || busy) return;
    const pick = sel.filter((i) => !map[i]);
    if (!pick.length) {
      toast('选中的牙位都已经记录过了', 'info');
      onSelChange([]);
      return;
    }
    setBusy(true);
    try {
      /* 等接口真正写入成功再清空选中并提示成功；失败时保留选中，方便直接重试 */
      await onAdd(pick);
      onSelChange([]);
      onMenuChange(null);
      toast(pick.length === 1 ? '已记录 1 颗牙' : '已记录选中的 ' + pick.length + ' 颗牙', 'ok');
    } catch {
      /* 父级已经弹出错误提示 */
    } finally {
      setBusy(false);
    }
  };

  const teeth = [];
  for (let i = 0; i < 20; i++) {
    const p = toothPos(i);
    const rec = map[i];
    const isSel = sel.indexOf(i) !== -1;
    const on = !!rec;
    const kind = toothKind(i);
    const label = toothFull(i) + (on ? '，已记录' + toothOrderLabel(rec) : isSel ? '，已选中，再点一下取消' : '，未长出，点击选中');
    const inner = (
      <>
        {on ? <span className="tooth__badge">{rec.order}</span> : null}
        <Icon name={'tooth-' + kind} size="17px" />
        <span className="tooth__chk">
          <Icon name="check" size="10px" />
        </span>
      </>
    );
    teeth.push(
      readOnly ? (
        <span key={i} className={'tooth tooth--' + kind + (on ? ' is-on tooth--ro' : ' tooth--ro')} data-tooth={i} style={{ left: p.left.toFixed(2) + '%', top: p.top.toFixed(2) + '%' }} role="img" aria-label={label}>
          {inner}
        </span>
      ) : (
        <button
          key={i}
          type="button"
          className={'tooth tooth--' + kind + (isSel ? ' is-sel' : '')}
          data-tooth={i}
          style={{ left: p.left.toFixed(2) + '%', top: p.top.toFixed(2) + '%' }}
          aria-pressed={on || isSel ? 'true' : 'false'}
          aria-label={label}
          disabled={busy}
          onClick={() => onToothClick(i)}
        >
          {inner}
        </button>
      ),
    );
  }

  const toothCard = (
    <div className="card tooth-card">
      <div className="tooth-card__head">
        <span className="tooth-card__title">
          <Icon name="tooth" size="22px" />
          牙齿成长
        </span>
        <span className="tooth-card__count" id="toothCount">
          已长 {total}/20
        </span>
      </div>
      <div className="tooth-sides">
        <span>宝宝右侧</span>
        <span>宝宝左侧</span>
      </div>
      <div className="mouth" role="group" aria-label="乳牙位置图，共 20 颗">
        <div className="mouth__gum" />
        <div className="mouth__inner">
          <span>上牙</span>
          <span className="mouth__bridge" />
          <span>下牙</span>
        </div>
        {teeth}
      </div>
      <div className="tooth-legend">
        <span>
          <i />
          未长出
        </span>
        <span className="is-on">
          <i>
            <Icon name="check" size="12px" />
          </i>
          已记录
        </span>
      </div>
      {readOnly ? null : (
        <>
          <div className="tooth-mode">
            <span className="tooth-mode__hint">
              {sel.length
                ? '已选中 ' + sel.length + ' 颗，再点一下可以取消选中；选好后点下面按钮记录。'
                : '点一颗还没长出的牙齿选中它，再点一下取消；同一时间冒出的几颗可以一起选。点已长出的牙可改日期或删除。'}
            </span>
          </div>
          <button type="button" className="btn btn--primary" id="toothAddSel" disabled={!sel.length || busy} onClick={() => void onAddSel()}>
            <Icon name="check" size="17px" />
            {busy ? '正在记录…' : sel.length ? '记录选中的 ' + sel.length + ' 颗' : '点上面的牙齿选择要记录的牙位'}
          </button>
        </>
      )}
    </div>
  );

  const recordCards = recs.map((rec) => {
    const names = rec.idx.map(toothShort).join('、');
    const open = menuId === rec.id;
    return (
      <div key={rec.id} className="card tooth-rec" data-trec={rec.id}>
        <div className="tooth-rec__top">
          <div style={{ minWidth: 0, display: 'grid', gap: 1 }}>
            <div className="tooth-rec__title">{toothOrderLabel(rec)}</div>
            <div className="tooth-rec__where">{names}</div>
            <div className="tooth-rec__note">{rec.note || names + '开始萌出'}</div>
          </div>
          <span className="tooth-rec__when">{toothWhen(rec)}</span>
          <button
            type="button"
            className="tooth-rec__menu"
            data-tmenu={rec.id}
            aria-label={'编辑或删除' + toothOrderLabel(rec) + '记录'}
            aria-expanded={open ? 'true' : 'false'}
            onClick={() => onMenuChange(menuId === rec.id ? null : rec.id)}
          >
            ⋮
          </button>
        </div>
        {open ? (
          <div className="tooth-rec__edit">
            <label style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--ink-2)' }} htmlFor={'td-' + rec.id}>
              日期
            </label>
            <input
              className="input"
              type="date"
              id={'td-' + rec.id}
              data-tdate={rec.id}
              value={rec.date}
              max={TODAY}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                onDateChange(rec.id, v);
                onMenuChange(rec.id);
              }}
            />
            <button
              type="button"
              className="btn btn--danger btn--sm"
              data-tdel={rec.id}
              onClick={() => {
                onMenuChange(null);
                onDelete(rec.id);
              }}
            >
              <Icon name="trash" size="15px" />
              删除这颗
            </button>
          </div>
        ) : null}
      </div>
    );
  });

  if (readOnly) return toothCard;

  if (layout === 'split') {
    return (
      <div className="rec-cols rec-cols--wide">
        {toothCard}
        <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          <div className="sec-head" style={{ marginBottom: 0 }}>
            <h3 className="sec-title" style={{ fontSize: 18 }}>
              萌出记录
            </h3>
            <span className="badge badge--muted">{recs.length} 条</span>
          </div>
          {recs.length ? (
            <div className="tooth-records">{recordCards}</div>
          ) : (
            <div className="card" style={{ padding: 0 }}>
              <div className="empty" style={{ padding: '22px 12px' }}>
                <span style={{ width: 130 }} aria-hidden="true">
                  <Art kind="tooth" />
                </span>
                <span className="empty__title">还没有萌出记录</span>
                <span style={{ fontSize: 13 }}>点左边任意一颗还没长出的牙齿开始记录。</span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {toothCard}
      <div className="sec-head" style={{ marginTop: 18 }}>
        <h3>萌出记录</h3>
        <span className="badge badge--muted">{recs.length} 条</span>
      </div>
      {recs.length ? (
        <div className="tooth-records">{recordCards}</div>
      ) : (
        <div className="empty">
          <span style={{ width: 140 }} aria-hidden="true">
            <Art kind="tooth" />
          </span>
          <span className="empty__title">还没有萌出记录</span>
          <span style={{ fontSize: '13.5px' }}>点上面任意一颗还没长出的牙齿开始记录。</span>
        </div>
      )}
    </>
  );
}
