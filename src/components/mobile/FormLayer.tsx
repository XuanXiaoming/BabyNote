'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Art, Icon } from '../Icon';
import { uploadCroppedPhotoPair, uploadMedia, compressImage } from '@/lib/upload-client';
import { errMsg } from '@/lib/client-api';
import { usePhotoCrop } from '@/lib/usePhotoCrop';
import { TODAY, formatSleepDetail, normalizeSleepRange, nowDateTimeLocal, nowTime, toothErupted, type MilestoneItem, type RecType, type ToastKind } from '@/lib/data';
import type { MobileBaby } from './types';

export interface MobileSaveRec {
  type: RecType;
  time: string;
  title: string;
  detail: string;
  /** 用示例照片时的插画类型（如 photo / balloon），与 photoMediaId 二选一 */
  art: string | null;
  /** 1:1 裁剪图（卡片 / 分享用） */
  photoMediaId: string | null;
  /** 上传时未裁剪的完整原图（详情查看用） */
  photoOriginalMediaId?: string | null;
  height?: number;
  weight?: number;
  date?: string;
  sleep?: { start: string; end: string; kind: string; wakes: number } | null;
  itemId?: string | null;
}

export interface FormRequest {
  key: number;
  type: RecType;
  itemId: string | null;
  prefill: string | null;
}

export interface UploadView {
  name: string;
  stage: 'compress' | 'upload' | 'done';
  pct: number;
  srcMB: number;
  outMB: number;
}

/* 牙齿圆形牙弓只在“出牙”表单里用到，按需加载避免拖慢其他记录表单 */
const ToothPanel = dynamic(() => import('../ToothPanel').then((m) => m.ToothPanel), { ssr: false });

const FORM_TITLES: Record<string, string> = {
  feed: '喂养记录',
  sleep: '睡眠记录',
  diaper: '拉便记录',
  growth: '身高体重',
  tooth: '出牙记录',
  milestone: '里程碑',
  note: '备注',
};

const FEED_TYPES = ['母乳', '配方奶', '辅食', '其他'];
const SLEEP_KINDS: { v: string; l: string }[] = [
  { v: '小睡', l: '小睡' },
  { v: '夜睡', l: '夜睡' },
];

/** 开始 / 结束都是完整日期时间（datetime-local），时长 = 结束 - 开始；跨自然日标记为跨夜 */
function sleepInfo(s: string, e: string): { dur: number; cross: boolean } | null {
  if (!s || !e) return null;
  const r = normalizeSleepRange(TODAY, s, e);
  if (!r) return { dur: 0, cross: false };
  return { dur: r.durationMin, cross: r.cross };
}

export function UploadFileCard({ upload }: { upload: UploadView }) {
  return (
    <div className="media-file">
      <div className="media-file__row">
        <Icon name="image" size="18px" />
        <span className="od-truncate od-fill" style={{ maxWidth: 170 }}>
          {upload.name}
        </span>
        <span className="media-file__size">{(upload.stage === 'compress' ? upload.srcMB : upload.outMB || upload.srcMB).toFixed(1)} MB</span>
      </div>
      <div className="progress">
        <div className="progress__bar progress__bar--blue" style={{ width: (upload.stage === 'compress' ? 12 : upload.pct) + '%' }} />
      </div>
      <div className="card-sub" role="status" aria-live="polite">
        {upload.stage === 'compress' ? '正在压缩照片…（原文件 ' + upload.srcMB.toFixed(1) + ' MB）' : null}
        {upload.stage === 'upload' ? '正在上传… ' + upload.pct + '%（压缩后 ' + upload.outMB.toFixed(1) + ' MB）' : null}
        {upload.stage === 'done' ? (
          <>
            <b style={{ color: 'var(--ok)' }}>上传完成</b> · 已压缩到 {upload.outMB.toFixed(1)} MB，将嵌入这条记录显示
          </>
        ) : null}
      </div>
    </div>
  );
}

interface FormLayerProps {
  request: FormRequest;
  baby: MobileBaby;
  onClose: () => void;
  /** 保存成功：父级负责调用 API、关闭弹层、刷新并 toast */
  onSaved: (rec: MobileSaveRec) => Promise<void> | void;
  /** 出牙「完成」 */
  onToothDone: () => void;
  onToothAdd: (idxs: number[]) => void | Promise<void>;
  onToothDelete: (id: string) => void;
  onToothDate: (id: string, date: string) => void;
  toast: (msg: string, kind?: ToastKind) => void;
}

/** 手机端记录表单（全屏弹层）：7 类记录，照片真实压缩上传；去掉视频 */
export function FormLayer({ request, baby, onClose, onSaved, onToothDone, onToothAdd, onToothDelete, onToothDate, toast }: FormLayerProps) {
  const type = request.type;
  const itemId = request.itemId;
  const item: MilestoneItem | undefined = itemId ? baby.catalog.find((x) => x.id === itemId) : undefined;

  const [time, setTime] = useState(() => nowTime());
  const [feedType, setFeedType] = useState('配方奶');
  const [ml, setMl] = useState('');
  const [content, setContent] = useState(request.prefill && type === 'note' ? request.prefill : '');
  const [note, setNote] = useState(request.prefill && type !== 'note' ? request.prefill : '');
  const [start, setStart] = useState(() => nowDateTimeLocal(0));
  const [end, setEnd] = useState(() => nowDateTimeLocal(60));
  const [sleepKind, setSleepKind] = useState('小睡');
  const [wake, setWake] = useState(0);
  const [date, setDate] = useState(TODAY);
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  /* 普通记录照片 */
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [photoOriginalId, setPhotoOriginalId] = useState<string | null>(null);
  const [sampleArt, setSampleArt] = useState<string | null>(null);
  const [mfUpload, setMfUpload] = useState<UploadView | null>(null);

  /* 里程碑照片 */
  const [mlPhotoUrl, setMlPhotoUrl] = useState<string | null>(null);
  const [mlPhotoId, setMlPhotoId] = useState<string | null>(null);
  const [mlPhotoOriginalId, setMlPhotoOriginalId] = useState<string | null>(null);
  const [mlArt, setMlArt] = useState<string | null>(null);
  const [mlUpload, setMlUpload] = useState<UploadView | null>(null);

  /* 出牙 */
  const [toothSel, setToothSel] = useState<number[]>([]);
  const [toothMenuId, setToothMenuId] = useState<string | null>(null);
  const [toothBusy, setToothBusy] = useState(false);

  const mfFileRef = useRef<HTMLInputElement>(null);
  const mlFileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const errText = (id: string) =>
    errors[id] ? (
      <span className="error-text" id={id + '-err'}>
        <Icon name="alert" size="14px" />
        <span>{errors[id]}</span>
      </span>
    ) : null;

  const clearError = (id: string) =>
    setErrors((e) => {
      if (!(id in e)) return e;
      const next = { ...e };
      delete next[id];
      return next;
    });

  const failWith = (errs: Record<string, string>) => {
    setErrors(errs);
    window.setTimeout(() => {
      const el = document.querySelector('#formBody [aria-invalid="true"]') as HTMLElement | null;
      if (el) el.focus();
    }, 0);
    return null;
  };

  const showMl = feedType === '母乳' || feedType === '配方奶';
  const durInfo = sleepInfo(start, end);

  /* ---------- 照片：1:1 裁剪图 + 压缩原图一起上传 ---------- */
  const uploadPhoto = async (cropped: File | undefined | null, original?: File | null, kind: 'record' | 'milestone' = 'record') => {
    if (!cropped) return;
    const src = original || cropped;
    if (!/^image\//.test(src.type || '')) {
      toast('只支持 JPG / PNG / WebP 等图片文件', 'err');
      return;
    }
    const setU = kind === 'record' ? setMfUpload : setMlUpload;
    setU({ name: src.name || '照片.jpg', stage: 'compress', pct: 0, srcMB: src.size / 1048576, outMB: 0 });
    try {
      const res = await uploadCroppedPhotoPair(src, cropped, (st) => {
        if (!alive.current) return;
        setU({ name: st.name, stage: st.stage === 'compress' ? 'compress' : st.stage === 'upload' ? 'upload' : 'done', pct: st.pct, srcMB: st.srcMB, outMB: st.outMB });
      });
      if (!alive.current) return;
      if (kind === 'record') {
        setPhotoUrl(res.photo.url);
        setPhotoId(res.photo.id);
        setPhotoOriginalId(res.original.id);
        setSampleArt(null);
      } else {
        setMlPhotoUrl(res.photo.url);
        setMlPhotoId(res.photo.id);
        setMlPhotoOriginalId(res.original.id);
        setMlArt(null);
      }
      toast('照片已上传', 'ok');
    } catch (e) {
      if (alive.current) setU(null);
      toast(errMsg(e), 'err');
    }
  };

  /* 照片统一先 1:1 裁剪，再同时上传裁剪图 + 原图 */
  const cropKindRef = useRef<'record' | 'milestone'>('record');
  const photoCrop = usePhotoCrop({ toast, onCropped: (cropped, original) => uploadPhoto(cropped, original, cropKindRef.current) });

  /* ---------- 读数与校验 ---------- */
  const readForm = (): MobileSaveRec | null => {
    const attach = (obj: Omit<MobileSaveRec, 'art' | 'photoMediaId'>): MobileSaveRec => ({
      ...obj,
      art: photoId ? null : sampleArt,
      photoMediaId: photoId || null,
      photoOriginalMediaId: photoId ? photoOriginalId || null : null,
    });
    const uploading = mfUpload && mfUpload.stage !== 'done';
    if (type !== 'tooth' && type !== 'milestone' && uploading) {
      toast('照片还在上传中，请稍候或先移除照片', 'info');
      return null;
    }
    if (type === 'growth') {
      const errs: Record<string, string> = {};
      const h = height.trim();
      const w = weight.trim();
      if (!(parseFloat(h) > 0)) errs.fHeight = '请填写身高，需要是大于 0 的数字';
      if (!(parseFloat(w) > 0)) errs.fWeight = '请填写体重，需要是大于 0 的数字';
      if (!date) errs.fDate = '请选择日期';
      if (Object.keys(errs).length) return failWith(errs);
      return attach({
        type: 'growth',
        time: nowTime(),
        title: '身高 ' + parseFloat(h) + ' cm · 体重 ' + parseFloat(w) + ' kg',
        detail: note.trim() || '记录日期 ' + date,
        height: parseFloat(h),
        weight: parseFloat(w),
      });
    }
    if (type === 'feed') {
      const errs: Record<string, string> = {};
      if (!time) errs.fTime = '请选择喂养时间';
      const mlRaw = showMl ? ml.trim() : '';
      if (mlRaw !== '' && !(parseFloat(mlRaw) > 0)) errs.fMl = '奶量需要是大于 0 的数字';
      if (Object.keys(errs).length) return failWith(errs);
      const c = content.trim();
      const title = mlRaw !== '' ? feedType + ' ' + parseFloat(mlRaw) + ' ml' : c ? feedType + ' · ' + c : feedType;
      const parts: string[] = [];
      if (c) parts.push('内容：' + c);
      if (note.trim()) parts.push(note.trim());
      return attach({ type: 'feed', time, title, detail: parts.join(' · ') });
    }
    if (type === 'sleep') {
      const errs: Record<string, string> = {};
      if (!start) errs.fStart = '请选择开始时间';
      if (!end) errs.fEnd = '请选择结束时间';
      if (Object.keys(errs).length) return failWith(errs);
      const range = normalizeSleepRange(TODAY, start, end);
      if (!range) return failWith({ fEnd: '结束时间需要晚于开始时间' });
      const hh = Math.floor(range.durationMin / 60);
      const mm = range.durationMin % 60;
      const kind = sleepKind === '夜睡' ? '夜睡' : '小睡';
      return attach({
        type: 'sleep',
        date: range.startDate,
        time: range.startTime,
        title: '睡眠 ' + hh + ' 小时 ' + mm + ' 分钟',
        detail: formatSleepDetail(range, kind, wake, note.trim()),
        sleep: { start: range.startDT, end: range.endDT, kind, wakes: wake },
      });
    }
    if (type === 'diaper') {
      if (!time) return failWith({ fTime: '请选择时间' });
      return attach({ type: 'diaper', time, title: '拉便', detail: note.trim() || '已记录' });
    }
    if (type === 'tooth') return null;
    if (type === 'milestone') {
      if (!item) {
        toast('请先选择一个里程碑项目', 'err');
        return null;
      }
      if (item.recorded) {
        toast('「' + item.title + '」已经记录过了，不能重复添加', 'err');
        return null;
      }
      if (!date) return failWith({ fDate: '请选择日期' });
      if (mlUpload && mlUpload.stage !== 'done') {
        toast('照片还在上传中，请稍候', 'info');
        return null;
      }
      return {
        type: 'milestone',
        time: nowTime(),
        title: item.title,
        detail: note.trim() || item.age + ' · ' + item.group + ' · 已达成',
        art: mlPhotoId ? null : mlArt,
        photoMediaId: mlPhotoId || null,
        photoOriginalMediaId: mlPhotoId ? mlPhotoOriginalId || null : null,
        date,
        itemId: item.id,
      };
    }
    /* note */
    const errs: Record<string, string> = {};
    if (!time) errs.fTime = '请选择时间';
    if (!content.trim()) errs.fNote = '写点什么再保存吧';
    if (Object.keys(errs).length) return failWith(errs);
    return attach({ type: 'note', time, title: '备注', detail: content.trim() });
  };

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const saveClick = async () => {
    if (savingRef.current) return;
    const rec = readForm();
    if (!rec) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await onSaved(rec);
    } finally {
      savingRef.current = false;
      if (alive.current) setSaving(false);
    }
  };

  /* ---------- 字段片段 ---------- */
  const chipRow = (name: string, options: (string | { v: string; l: string })[], selected: string, onPick: (v: string) => void) => (
    <div className="chip-row" role="group" aria-labelledby={name === 'feedType' ? 'feedTypeLabel' : 'sleepKindLabel'}>
      {options.map((o) => {
        const val = typeof o === 'string' ? o : o.v;
        const lab = typeof o === 'string' ? o : o.l;
        return (
          <button key={name + ':' + val} type="button" className="chip" data-chip={name} data-val={val} aria-pressed={val === selected} onClick={() => onPick(val)}>
            {lab}
          </button>
        );
      })}
    </div>
  );

  const timeField = (id: string, label: string, value: string, setValue: (v: string) => void) => (
    <div className="field">
      <label htmlFor={id}>
        {label} <span aria-hidden="true">*</span>
      </label>
      <input
        className="input"
        type="time"
        id={id}
        value={value}
        required
        aria-invalid={errors[id] ? 'true' : undefined}
        onChange={(e) => {
          setValue(e.target.value);
          clearError(id);
        }}
      />
      {errText(id)}
    </div>
  );

  const dateField = (id: string, label: string, value: string, setValue: (v: string) => void) => (
    <div className="field">
      <label htmlFor={id}>
        {label} <span aria-hidden="true">*</span>
      </label>
      <input
        className="input"
        type="date"
        id={id}
        value={value}
        max={TODAY}
        required
        aria-invalid={errors[id] ? 'true' : undefined}
        onChange={(e) => {
          setValue(e.target.value);
          clearError(id);
        }}
      />
      {errText(id)}
    </div>
  );

  const noteField = (id: string, label: string, placeholder: string, value: string, setValue: (v: string) => void) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea className="textarea" id={id} placeholder={placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
    </div>
  );

  const hasMfPhoto = !!(photoUrl || sampleArt);
  const mediaBlock = (
    <div className="field">
      <span className="field-label">照片（可选，嵌入这条记录显示）</span>
      <div className="media-pick">
        {hasMfPhoto ? (
          <div className="media-preview">
            <div className="art-thumb">{photoUrl ? <img className="photo-thumb" src={photoUrl} alt="已选择的照片" /> : <Art kind={sampleArt as string} />}</div>
          </div>
        ) : null}
        <div className="media-files" id="mfFiles" aria-live="polite">
          {mfUpload ? <UploadFileCard upload={mfUpload} /> : null}
        </div>
        <input
          ref={mfFileRef}
          type="file"
          id="mfFile"
          accept="image/*"
          className="sr-only"
          aria-label="选择照片（可从相册选择或拍照）"
          onChange={(e) => {
            cropKindRef.current = 'record';
            photoCrop.open(e.target.files && e.target.files[0]);
            e.target.value = '';
          }}
        />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--blue btn--sm" id="mfPickPhoto" disabled={!!mfUpload && mfUpload.stage !== 'done'} onClick={() => mfFileRef.current?.click()}>
            <Icon name="camera" size="17px" />
            选择照片
          </button>
          <button
            type="button"
            className="btn btn--sm"
            id="mfSamplePhoto"
            onClick={() => {
              setMfUpload(null);
              setPhotoUrl(null);
              setPhotoId(null);
              setPhotoOriginalId(null);
              setSampleArt('photo');
              toast('已放入示例照片', 'info');
            }}
          >
            用示例照片
          </button>
          {hasMfPhoto || mfUpload ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              id="mfClear"
              onClick={() => {
                setMfUpload(null);
                setPhotoUrl(null);
                setPhotoId(null);
                setPhotoOriginalId(null);
                setSampleArt(null);
                if (mfFileRef.current) mfFileRef.current.value = '';
              }}
            >
              移除
            </button>
          ) : null}
        </div>
        <p className="hint" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
          不单独做相册，照片跟着这条记录显示；上传前自动压缩到 ≤ 5 MB，并显示真实的压缩与上传进度。
        </p>
      </div>
    </div>
  );

  const numBlur = (id: 'fHeight' | 'fWeight' | 'fMl', value: string) => {
    if (value === '') {
      clearError(id);
      return;
    }
    const v = parseFloat(value);
    if (!(v > 0)) {
      setErrors((e) => ({ ...e, [id]: id === 'fHeight' ? '身高需要是大于 0 的数字' : id === 'fWeight' ? '体重需要是大于 0 的数字' : '奶量需要是大于 0 的数字' }));
    } else {
      clearError(id);
    }
  };

  let body: ReactNode = null;
  if (type === 'growth') {
    body = (
      <>
        {dateField('fDate', '日期', date, setDate)}
        <div className="field">
          <label htmlFor="fHeight">
            身高（cm）<span aria-hidden="true"> *</span>
          </label>
          <div className="input-group">
            <input
              className="input"
              id="fHeight"
              type="number"
              inputMode="decimal"
              step="0.1"
              min={30}
              max={150}
              placeholder="例如 76.5"
              value={height}
              aria-invalid={errors.fHeight ? 'true' : undefined}
              onChange={(e) => {
                setHeight(e.target.value);
                clearError('fHeight');
              }}
              onBlur={() => numBlur('fHeight', height)}
            />
            <span className="input-affix">cm</span>
          </div>
          {errText('fHeight')}
        </div>
        <div className="field">
          <label htmlFor="fWeight">
            体重（kg）<span aria-hidden="true"> *</span>
          </label>
          <div className="input-group">
            <input
              className="input"
              id="fWeight"
              type="number"
              inputMode="decimal"
              step="0.05"
              min={1.5}
              max={40}
              placeholder="例如 10.2"
              value={weight}
              aria-invalid={errors.fWeight ? 'true' : undefined}
              onChange={(e) => {
                setWeight(e.target.value);
                clearError('fWeight');
              }}
              onBlur={() => numBlur('fWeight', weight)}
            />
            <span className="input-affix">kg</span>
          </div>
          {errText('fWeight')}
        </div>
        {noteField('fNote', '备注', '例如：社区体检，比上月长高 1.2 cm', note, setNote)}
        {mediaBlock}
      </>
    );
  } else if (type === 'feed') {
    body = (
      <>
        {timeField('fTime', '时间', time, setTime)}
        <div className="field">
          <span className="field-label" id="feedTypeLabel">
            类型 <span aria-hidden="true">*</span>
          </span>
          {chipRow('feedType', FEED_TYPES, feedType, setFeedType)}
        </div>
        <div className="field" id="feedMlField" hidden={!showMl}>
          <label htmlFor="fMl">奶量（ml，可选）</label>
          <div className="input-group">
            <input
              className="input"
              id="fMl"
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              step={5}
              placeholder="例如 120"
              value={ml}
              aria-invalid={errors.fMl ? 'true' : undefined}
              onChange={(e) => {
                setMl(e.target.value);
                clearError('fMl');
              }}
              onBlur={() => numBlur('fMl', ml)}
            />
            <span className="input-affix">ml</span>
          </div>
          {errText('fMl')}
        </div>
        <div className="field">
          <label htmlFor="fContent">内容文本（可选）</label>
          <input className="input" id="fContent" type="text" placeholder="例如：南瓜米糊半碗 / 苹果泥" value={content} onChange={(e) => setContent(e.target.value)} />
        </div>
        {noteField('fNote', '备注', '例如：胃口很好', note, setNote)}
        {mediaBlock}
      </>
    );
  } else if (type === 'sleep') {
    body = (
      <>
        <div className="field">
          <label htmlFor="fStart">
            开始时间 <span aria-hidden="true">*</span>
          </label>
          <input
            className="input"
            type="datetime-local"
            id="fStart"
            value={start}
            required
            aria-invalid={errors.fStart ? 'true' : undefined}
            onChange={(e) => {
              setStart(e.target.value);
              clearError('fStart');
              clearError('fEnd');
            }}
          />
          {errText('fStart')}
        </div>
        <div className="field">
          <label htmlFor="fEnd">
            结束时间 <span aria-hidden="true">*</span>
          </label>
          <input
            className="input"
            type="datetime-local"
            id="fEnd"
            value={end}
            required
            aria-invalid={errors.fEnd ? 'true' : undefined}
            onChange={(e) => {
              setEnd(e.target.value);
              clearError('fEnd');
            }}
          />
          {errText('fEnd')}
        </div>
        <div className="inline-note inline-note--mint" role="status" aria-live="polite">
          <span id="durIco">
            <Icon name="clock" size="18px" />
          </span>
          <span id="durText">
            {durInfo ? '时长自动计算：' + Math.floor(durInfo.dur / 60) + ' 小时 ' + (durInfo.dur % 60) + ' 分钟' + (durInfo.cross ? '（跨夜）' : '') : '填好开始和结束时间后自动计算时长'}
          </span>
        </div>
        <div className="field">
          <span className="field-label" id="sleepKindLabel">
            睡眠类型
          </span>
          {chipRow('sleepKind', SLEEP_KINDS, sleepKind, setSleepKind)}
        </div>
        <div className="field">
          <span className="field-label" id="wakeLabel">
            起夜次数
          </span>
          <div className="stepper" role="group" aria-labelledby="wakeLabel">
            <button type="button" className="stepper__btn" id="wakeMinus" aria-label="减少起夜次数" onClick={() => setWake((w) => Math.max(0, w - 1))}>
              −
            </button>
            <span className="stepper__val od-nowrap" id="wakeVal">
              {wake}
            </span>
            <button type="button" className="stepper__btn" id="wakePlus" aria-label="增加起夜次数" onClick={() => setWake((w) => Math.min(12, w + 1))}>
              +
            </button>
          </div>
        </div>
        {noteField('fNote', '备注', '例如：睡前听了两个故事', note, setNote)}
        {mediaBlock}
      </>
    );
  } else if (type === 'diaper') {
    body = (
      <>
        {timeField('fTime', '时间', time, setTime)}
        {noteField('fNote', '备注', '例如：黄色糊状，量正常', note, setNote)}
        {mediaBlock}
        <div className="inline-note">
          <span>
            <Icon name="info" size="16px" />
          </span>
          <span>拉便记录只记时间和备注，其他细节不记录。</span>
        </div>
      </>
    );
  } else if (type === 'tooth') {
    body = (
      <ToothPanel
        baby={baby}
        sel={toothSel}
        onSelChange={setToothSel}
        menuId={toothMenuId}
        onMenuChange={setToothMenuId}
        onAdd={onToothAdd}
        onDelete={onToothDelete}
        onDateChange={onToothDate}
        toast={toast}
        layout="stack"
      />
    );
  } else if (type === 'milestone') {
    if (!item) {
      body = null;
    } else {
      const hasMlPhoto = !!(mlPhotoUrl || mlArt);
      body = (
        <>
          <div className="card card--tint-c" style={{ background: 'var(--coral-soft)', display: 'grid', gap: 4, padding: '12px 14px' }}>
            <span className="card-sub" style={{ fontWeight: 700 }}>
              固定里程碑项目 · 每个宝宝只能记录一次
            </span>
            <div className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
              <span className="badge badge--y">{item.age}</span>
              <span className="badge badge--muted">{item.group}</span>
            </div>
            <div className="hand" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3 }}>
              {item.title}
            </div>
          </div>
          {dateField('fDate', '日期', date, setDate)}
          <div className="field">
            <span className="field-label">照片（可选，仅支持照片）</span>
            <div className="media-pick">
              {hasMlPhoto ? (
                <div className="media-preview" id="mlPreview">
                  <div className="art-thumb">{mlPhotoUrl ? <img className="photo-thumb" src={mlPhotoUrl} alt="已选择的里程碑照片预览" /> : <Art kind={mlArt as string} />}</div>
                </div>
              ) : null}
              <div className="media-files" id="mlFiles" aria-live="polite">
                {mlUpload ? <UploadFileCard upload={mlUpload} /> : null}
              </div>
              <input
                ref={mlFileRef}
                type="file"
                id="mlFile"
                accept="image/*"
                className="sr-only"
                aria-label="选择里程碑照片（可从相册选择或拍照）"
                onChange={(e) => {
                  cropKindRef.current = 'milestone';
                  photoCrop.open(e.target.files && e.target.files[0]);
                  e.target.value = '';
                }}
              />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn--blue btn--sm" id="mlPickPhoto" disabled={!!mlUpload && mlUpload.stage !== 'done'} onClick={() => mlFileRef.current?.click()}>
                  <Icon name="camera" size="17px" />
                  拍照 / 选照片
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  id="mlSamplePhoto"
                  onClick={() => {
                    setMlUpload(null);
                    setMlPhotoUrl(null);
                    setMlPhotoId(null);
                    setMlPhotoOriginalId(null);
                    setMlArt('balloon');
                    toast('已放入示例照片', 'info');
                  }}
                >
                  用示例照片
                </button>
                {hasMlPhoto || mlUpload ? (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    id="mlClearPhoto"
                    onClick={() => {
                      setMlUpload(null);
                      setMlPhotoUrl(null);
                      setMlPhotoId(null);
                      setMlPhotoOriginalId(null);
                      setMlArt(null);
                      if (mlFileRef.current) mlFileRef.current.value = '';
                    }}
                  >
                    移除照片
                  </button>
                ) : null}
              </div>
              <p className="hint" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                里程碑只能添加照片；上传前自动压缩到 ≤ 5 MB，并显示真实的压缩与上传进度。
              </p>
            </div>
          </div>
          {noteField('fNote', '备注', '写下当时发生了什么、宝宝是什么反应', note, setNote)}
          <div className="inline-note">
            <span>
              <Icon name="share" size="16px" />
            </span>
            <span>保存后可在详情页点“分享”生成图片卡片；没有照片时卡片留白并提示“去拍一张”。</span>
          </div>
        </>
      );
    }
  } else {
    body = (
      <>
        {timeField('fTime', '时间', time, setTime)}
        <div className="field">
          <label htmlFor="fNote">
            内容 <span aria-hidden="true">*</span>
          </label>
          <textarea
            className="textarea"
            id="fNote"
            placeholder="今天想记下的小事…"
            required
            value={content}
            aria-invalid={errors.fNote ? 'true' : undefined}
            onChange={(e) => {
              setContent(e.target.value);
              clearError('fNote');
            }}
          />
          {errText('fNote')}
        </div>
        {mediaBlock}
      </>
    );
  }

  const title = type === 'tooth' ? '记录出牙' : FORM_TITLES[type] || '记录';

  /* 底部主按钮：选中了牙位就先真正写入出牙记录再收起；没选任何牙位则只是收起 */
  const toothDoneClick = async () => {
    if (toothBusy) return;
    const erupted = toothErupted(baby.teethRecords);
    const pick = toothSel.filter((i) => !erupted[i]);
    if (!pick.length) {
      onToothDone();
      return;
    }
    setToothBusy(true);
    try {
      await onToothAdd(pick);
      setToothSel([]);
      onToothDone();
    } catch {
      /* 父级已经弹出错误提示，保留选中方便重试 */
    } finally {
      if (alive.current) setToothBusy(false);
    }
  };

  return (
    <div className="layer layer--full" id="formLayer">
      <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="formTitle">
        <div className="sheet-head" style={{ paddingTop: 6 }}>
          <button type="button" className="icon-btn icon-btn--plain" aria-label="返回" onClick={onClose}>
            <Icon name="chevron-left" size="22px" />
          </button>
          <h3 id="formTitle">{title}</h3>
          <span className="od-spacer" style={{ width: 44, height: 44 }} />
        </div>
        <div className="form-scroll" ref={scrollRef}>
          <div className="form-body" id="formBody">
            {body}
          </div>
        </div>
        <div className="form-foot" id="formFoot">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            {type === 'tooth' ? '收起' : '取消'}
          </button>
          {type === 'tooth' ? (
            <button type="button" className="btn btn--primary" id="toothDone" disabled={toothBusy} onClick={() => void toothDoneClick()}>
              {toothBusy ? <span className="spin" style={{ display: 'inline-flex' }}><Icon name="refresh" size="18px" /></span> : <Icon name="check" size="18px" />}
              {toothBusy ? '正在记录…' : toothSel.length ? '记录选中的 ' + toothSel.length + ' 颗' : '完成'}
            </button>
          ) : (
            <button type="button" className="btn btn--primary" id="formSave" disabled={saving} onClick={saveClick}>
              {saving ? <span className="spin" style={{ display: 'inline-flex' }}><Icon name="refresh" size="18px" /></span> : <Icon name="check" size="18px" />}
              {saving ? '正在保存…' : '保存记录'}
            </button>
          )}
        </div>
      </div>
      {photoCrop.dialog}
    </div>
  );
}

export { compressImage, uploadMedia };
