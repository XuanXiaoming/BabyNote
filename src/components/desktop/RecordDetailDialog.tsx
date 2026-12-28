'use client';

import type { CSSProperties } from 'react';
import { Dialog } from '../Dialog';
import { Art, Icon, Mascot } from '../Icon';
import { TODAY, typeMeta, type Rec } from '@/lib/data';

interface RecordDetailDialogProps {
  open: boolean;
  rec: Rec | null;
  babyName: string;
  onClose: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onShare: (rec: Rec) => void;
}

/** 桌面端「记录详情」弹窗：展开查看整条记录与完整照片 */
export function RecordDetailDialog({ open, rec, babyName, onClose, onEdit, onDelete, onShare }: RecordDetailDialogProps) {
  return (
    <Dialog
      id="recordDetailDialog"
      open={open}
      onClose={onClose}
      title="记录详情"
      titleId="recordDetailTitle"
      width="min(640px, calc(100% - 32px))"
      bodyId="recordDetailBody"
      footer={
        rec ? (
          <>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              关闭
            </button>
            <button type="button" className="btn btn--danger" id="recDetailDel" onClick={() => onDelete(rec.id)}>
              <Icon name="trash" size="17px" />
              删除
            </button>
            <button type="button" className="btn" id="recDetailShare" onClick={() => onShare(rec)}>
              <Icon name="share" size="17px" />
              分享
            </button>
            <button type="button" className="btn btn--primary" id="recDetailEdit" onClick={() => onEdit(rec.id)}>
              <Icon name="pencil" size="17px" />
              编辑记录
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            关闭
          </button>
        )
      }
    >
      {rec ? <RecordDetailBody rec={rec} babyName={babyName} /> : null}
    </Dialog>
  );
}

function RecordDetailBody({ rec, babyName }: { rec: Rec; babyName: string }) {
  const meta = typeMeta(rec.type);
  const date = rec.date || TODAY;
  const hasMedia = !!(rec.photo || rec.photoOriginal || rec.media);
  return (
    <>
      {hasMedia ? (
        <div className="art-thumb detail-media">
          {rec.photoOriginal || rec.photo ? (
            <img className="photo-thumb" src={(rec.photoOriginal || rec.photo) as string} alt={rec.title + ' 的照片'} />
          ) : (
            <Art kind={rec.media as string} />
          )}
          <span className="badge badge--m detail-media__tag">
            <Icon name="image" size="13px" />
            照片
          </span>
        </div>
      ) : (
        <div className="card card--flat detail-empty">
          <Mascot kind="rabbit" size={64} />
          <b className="hand" style={{ fontSize: 17 }}>
            这条记录没有附带照片
          </b>
          <span className="card-sub">点“编辑记录”可以在底部添加照片。</span>
        </div>
      )}
      <div className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
        <span className={'type-tag tone-' + meta.tone}>
          <Icon name={meta.icon} size="15px" />
          {meta.label}
        </span>
        <span className="badge badge--muted num">
          <Icon name="clock" size="12px" />
          {date}{rec.type === 'milestone' || !rec.time ? '' : ' ' + rec.time}
        </span>
        <span className="badge badge--muted">{rec.source === 'AI' ? 'AI 帮记' : rec.source}</span>
      </div>
      <h4 className="hand" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3 }}>
        {rec.title}
      </h4>
      {rec.detail ? (
        <div className="card card--flat">
          <p style={{ fontSize: 15, lineHeight: 1.7, color: 'var(--ink)', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{rec.detail}</p>
        </div>
      ) : (
        <p className="card-sub">这条记录没有填写备注。</p>
      )}
      <p className="card-sub">
        宝宝：{babyName} · 记录日期：{date}{rec.type === 'milestone' || !rec.time ? '' : ' ' + rec.time}
      </p>
    </>
  );
}
