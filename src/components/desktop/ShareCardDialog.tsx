'use client';

import { useEffect, useRef, useState } from 'react';
import { Dialog } from '../Dialog';
import { Art, Icon, Mascot } from '../Icon';
import { downloadCardPng, toneCssVars } from '@/lib/share-png';
import { useFitText } from '@/lib/useFitText';
import { errMsg } from '@/lib/client-api';
import { TYPES, type RecType, type ToastKind } from '@/lib/data';

export interface ShareCardInfo {
  title: string;
  note: string;
  date: string;
  time?: string;
  photo: string | null;
  media: string | null;
  /** 记录类型：决定右上角角标图标与配色（喂养 = 水滴等） */
  type: RecType;
}

/** 桌面端「分享卡片」窗口：里程碑详情 / 记录详情的分享按钮统一跳转到这里，预览并保存真实 PNG */
export function ShareCardDialog({
  open,
  card,
  babyName,
  onClose,
  toast,
}: {
  open: boolean;
  card: ShareCardInfo | null;
  babyName: string;
  onClose: () => void;
  toast: (msg: string, kind?: ToastKind) => void;
}) {
  const [ratio, setRatio] = useState<'3:4' | '1:1'>('3:4');
  const [savingPng, setSavingPng] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  /* 标题单行显示：放不下时自动缩小字号（20px → 最小 10px），保证卡片标题不换行 */
  const [titleRef, titleSize] = useFitText<HTMLSpanElement>(card?.title || '', 20, 10, [ratio, open, card?.title, card?.date, babyName]);

  useEffect(() => {
    if (open) {
      setRatio('3:4');
      setSavingPng(false);
    }
  }, [open, card?.title, card?.date]);

  if (!card) return null;
  const hasMedia = !!(card.photo || card.media);
  const meta = TYPES[card.type] || TYPES.note;
  const tone = toneCssVars(meta.tone);

  const savePng = async () => {
    if (!cardRef.current || savingPng) return;
    setSavingPng(true);
    try {
      const plainTitle = (card.title || '分享卡片').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 24);
      const fileName = `分享卡片-${plainTitle}-${ratio === '3:4' ? '3x4' : '1x1'}.png`;
      await downloadCardPng(
        { babyName, title: card.title, note: card.note, date: card.date, time: card.time, photo: card.photo, art: card.media, type: card.type, ratio },
        fileName,
      );
      toast('已开始下载 ' + fileName + '，请在浏览器的「下载」里查看', 'ok');
    } catch (e) {
      toast('生成图片失败：' + errMsg(e), 'err');
    } finally {
      setSavingPng(false);
    }
  };

  return (
    <Dialog
      id="shareCardDialog"
      open={open}
      onClose={onClose}
      title="分享卡片"
      titleId="shareDlgTitle"
      width="min(520px, calc(100% - 32px))"
      bodyId="shareDlgBody"
      footerId="shareDlgFoot"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            关闭
          </button>
          <button type="button" className="btn btn--primary" id="shareCardSave" disabled={savingPng} onClick={savePng}>
            {savingPng ? (
              <span className="spin" style={{ display: 'inline-flex' }}>
                <Icon name="refresh" size="18px" />
              </span>
            ) : (
              <Icon name="download" size="18px" />
            )}
            {savingPng ? '正在生成…' : '保存图片卡片'}
          </button>
        </>
      }
    >
      <div className="share-dlg">
        <div className="seg" role="group" aria-label="卡片比例">
          <button type="button" className="seg__btn" id="shareR34" aria-checked={ratio === '3:4'} onClick={() => setRatio('3:4')}>
            3:4 竖版
          </button>
          <button type="button" className="seg__btn" id="shareR11" aria-checked={ratio === '1:1'} onClick={() => setRatio('1:1')}>
            1:1 方版
          </button>
        </div>
        <div className="share-stage">
          <div className="share-card" data-ratio={ratio} ref={cardRef}>
            <span className="share-card__tape" aria-hidden="true" />
            <span className="share-card__sticker" aria-hidden="true" style={{ background: `var(${tone.bg})`, color: `var(${tone.ink})` }}>
              <Icon name={meta.icon} size="18px" />
            </span>
            <div className="share-card__media">
              <div className="share-card__photo">
                {hasMedia ? (
                  card.photo ? (
                    <img className="photo-thumb" src={card.photo} alt="分享卡片照片" />
                  ) : (
                    <Art kind={card.media as string} />
                  )
                ) : (
                  <div className="share-card__blank">
                    <Mascot kind="rabbit" size={60} />
                    <b>去拍一张</b>
                    <span>还没有照片，留白等你来补</span>
                  </div>
                )}
              </div>
            </div>
            <div className="share-card__text">
              <span className="share-card__kicker">
                <Icon name="baby" size="12px" />
                宝宝成长记 · {babyName}
              </span>
              <span className="share-card__title" ref={titleRef} style={{ fontSize: titleSize + 'px' }}>
                {card.title}
              </span>
              {card.note ? <span className="share-card__note">{card.note}</span> : null}
              <span className="share-card__kicker num">
                {card.date}
                {card.time ? ' ' + card.time : ''}
              </span>
            </div>
          </div>
        </div>
        <p className="card-sub" style={{ textAlign: 'center' }}>
          {hasMedia ? '照片在上，标题和文字在下；点“保存图片卡片”会生成 1080px 宽的 PNG 下载。' : '这条记录还没有照片，卡片显示“去拍一张”占位。'}
        </p>
      </div>
    </Dialog>
  );
}
