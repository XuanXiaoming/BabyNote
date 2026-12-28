'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog } from '../Dialog';
import { Icon, Art } from '../Icon';
import { ToothPanel } from '../ToothPanel';
import { uploadCroppedPhotoPair } from '@/lib/upload-client';
import { usePhotoCrop } from '@/lib/usePhotoCrop';
import { errMsg } from '@/lib/client-api';
import {
  TODAY,
  TYPE_KEYS,
  TYPES,
  formatSleepDetail,
  inferSleepKind,
  normalizeSleepRange,
  nowDateTimeLocal,
  nowTime,
  sleepEditPair,
  sleepNoteFromDetail,
  toothCountOf,
  toothErupted,
  type BabyCommon,
  type Rec,
  type RecType,
  type ToastKind,
} from '@/lib/data';

export interface DesktopBaby extends BabyCommon {
  birth: string;
  weight: number | null;
  height: number | null;
}

export interface RecSaveData {
  type: RecType;
  time: string;
  title: string;
  detail: string;
  /** 示例插画（用示例照片时，如 photo / balloon） */
  art: string | null;
  /** 已上传照片的媒体 id（1:1 裁剪图） */
  photoMediaId: string | null;
  /** 上传时未裁剪的完整原图媒体 id（详情查看用） */
  photoOriginalMediaId?: string | null;
  extra?: { height: number; weight: number };
  /** 睡眠记录：开始日期归为记录日期 */
  date?: string;
  sleep?: { start: string; end: string; kind: string; wakes: number } | null;
}

export interface RecDlgRequest {
  key: number;
  record: Rec | null;
  type: RecType;
}

interface Draft {
  time: string;
  feedType: string;
  ml: string;
  content: string;
  note: string;
  start: string;
  end: string;
  kind: string;
  wake: number;
  date: string;
  height: string;
  weight: string;
  art: string | null;
  photoMediaId: string | null;
  photoUrl: string | null;
  originalPhotoMediaId: string | null;
  originalPhotoUrl: string | null;
  photoName: string;
}

interface UploadView {
  name: string;
  stage: 'compress' | 'upload' | 'done';
  pct: number;
  srcMB: number;
  outMB: number;
}

const REC_HINTS: Record<string, string> = {
  feed: '喂养只保留时间、类型、可选奶量和可选内容，不记录左右侧和时长。',
  sleep: '开始和结束时间都包含日期（点输入框选日期与时间）；自动算时长，跨夜睡眠在统计里按两天显示；类型只需选小睡或夜睡。',
  diaper: '拉便记录只保留时间和备注，不记录其他细节。',
  growth: '身高体重会同步更新宝宝概览里的最新数值与统计图表。',
  tooth: '共 20 颗乳牙。点一颗还没长出的牙齿就记下它是第几颗和今天日期；同一时间冒出的几颗可以合并记录，点已长出的牙可改日期或删除。',
  note: '只记录时间和一段文字，适合随手记下的小事。',
};

const FEED_TYPES = ['母乳', '配方奶', '辅食', '其他'];
const SLEEP_KINDS: { v: string; l: string }[] = [
  { v: '小睡', l: '小睡' },
  { v: '夜睡', l: '夜睡' },
];

function recDefaultDraft(type: RecType, baby: DesktopBaby): Draft {
  const t = nowTime();
  return {
    time: t,
    feedType: '配方奶',
    ml: '',
    content: '',
    note: '',
    start: nowDateTimeLocal(0),
    end: nowDateTimeLocal(60),
    kind: type === 'sleep' ? '小睡' : '',
    wake: 0,
    date: TODAY,
    height: baby.height != null ? String(baby.height) : '',
    weight: baby.weight != null ? String(baby.weight) : '',
    art: null,
    photoMediaId: null,
    photoUrl: null,
    originalPhotoMediaId: null,
    originalPhotoUrl: null,
    photoName: '',
  };
}

function recDraftFrom(rec: Rec, baby: DesktopBaby, targetType: RecType): Draft {
  const d = recDefaultDraft(targetType, baby);
  const detail = rec.detail || '';
  const title = rec.title || '';
  let m: RegExpMatchArray | null;
  if (rec.photoId && rec.photo) {
    d.photoMediaId = rec.photoId;
    d.photoUrl = rec.photo;
    d.originalPhotoMediaId = rec.photoOriginalId || null;
    d.originalPhotoUrl = rec.photoOriginal || null;
    d.photoName = '已上传的照片';
  } else if (rec.media) {
    d.art = rec.media;
    d.photoName = '示例照片';
  }
  if (rec.type === 'feed') {
    d.time = rec.time || d.time;
    m = title.match(/^(母乳|配方奶|辅食|其他)/);
    if (m) d.feedType = m[1];
    m = title.match(/(\d+(?:\.\d+)?)\s*ml/);
    if (m) d.ml = m[1];
    m = detail.match(/内容：([^·]+)/);
    if (m) d.content = m[1].trim();
    d.note = detail.replace(/内容：[^·]+(·\s*)?/, '').trim();
  } else if (rec.type === 'sleep') {
    const fallbackDate = rec.date || TODAY;
    let sRaw = '';
    let eRaw = '';
    let kindRaw = '';
    let wakesRaw = 0;
    if (rec.sleep && rec.sleep.start && rec.sleep.end) {
      sRaw = rec.sleep.start;
      eRaw = rec.sleep.end;
      kindRaw = String(rec.sleep.kind || '');
      wakesRaw = Math.max(0, Number(rec.sleep.wakes) || 0);
    } else {
      m = detail.match(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/);
      if (m) {
        sRaw = m[1];
        eRaw = m[2];
      } else {
        sRaw = rec.time || '';
      }
      const km = detail.match(/·\s*(小睡|夜睡)/);
      kindRaw = km ? km[1] : '';
      const wm = detail.match(/起夜\s*(\d+)\s*次/);
      wakesRaw = wm ? parseInt(wm[1], 10) || 0 : 0;
    }
    const pair = sleepEditPair(fallbackDate, sRaw, eRaw);
    d.start = pair.start;
    d.end = pair.end;
    d.wake = wakesRaw;
    d.kind = kindRaw === '夜睡' || kindRaw === '小睡' ? kindRaw : pair.range ? inferSleepKind(pair.range.startMin, pair.range.endMin, pair.range.cross) : '小睡';
    d.note = sleepNoteFromDetail(detail);
  } else if (rec.type === 'growth') {
    m = title.match(/身高\s*([\d.]+)\s*cm/);
    if (m) d.height = m[1];
    m = title.match(/体重\s*([\d.]+)\s*kg/);
    if (m) d.weight = m[1];
    d.note = /^记录日期/.test(detail) ? '' : detail;
  } else if (rec.type === 'diaper') {
    d.time = rec.time || d.time;
    d.note = detail === '已记录' ? '' : detail;
  } else if (rec.type === 'note') {
    d.time = rec.time || d.time;
    d.content = detail;
  }
  return d;
}

function sleepMinutes(start: string, end: string): { dur: number; cross: boolean } {
  const r = normalizeSleepRange(TODAY, start, end);
  if (!r) return { dur: 0, cross: false };
  return { dur: r.durationMin, cross: r.cross };
}

interface RecordDialogProps {
  request: RecDlgRequest;
  open: boolean;
  baby: DesktopBaby;
  onClose: () => void;
  onSave: (data: RecSaveData, editingId: string | null) => void;
  onToothDone: () => void;
  onToothAdd: (idxs: number[]) => void | Promise<void>;
  onToothDelete: (id: string) => void;
  onToothDate: (id: string, date: string) => void;
  onOpenMilestonePicker: () => void;
  toast: (msg: string, kind?: ToastKind) => void;
}

/** 桌面端新增 / 编辑记录对话框（顶部 7 类贴纸切换，字段随类型变化，与手机端对齐；照片真实压缩上传） */
export function RecordDialog({
  request,
  open,
  baby,
  onClose,
  onSave,
  onToothDone,
  onToothAdd,
  onToothDelete,
  onToothDate,
  onOpenMilestonePicker,
  toast,
}: RecordDialogProps) {
  const rec = request.record;
  const [type, setType] = useState<RecType>(request.type);
  const [editingId, setEditingId] = useState<string | null>(rec && rec.type !== 'tooth' ? rec.id : null);
  const [draft, setDraft] = useState<Draft>(() => (rec ? recDraftFrom(rec, baby, request.type) : recDefaultDraft(request.type, baby)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [upload, setUpload] = useState<UploadView | null>(null);
  const [toothSel, setToothSel] = useState<number[]>([]);
  const [toothMenuId, setToothMenuId] = useState<string | null>(null);
  const [toothBusy, setToothBusy] = useState(false);

  const alive = useRef(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const clearErr = (id: string) =>
    setErrors((e) => {
      if (!(id in e)) return e;
      const next = { ...e };
      delete next[id];
      return next;
    });

  const isTooth = type === 'tooth';
  const title = isTooth ? '记录出牙' : rec ? '编辑记录' : '新增记录';
  const saveLabel = isTooth ? (toothBusy ? '正在记录…' : toothSel.length ? '记录选中的 ' + toothSel.length + ' 颗' : '完成') : rec ? '保存修改' : '保存记录';

  /* ---------- 照片：浏览器压缩 + 真实上传 ---------- */
  const handleFile = async (cropped: File | undefined | null, original?: File | null) => {
    if (!cropped) return;
    const src = original || cropped;
    setUpload({ name: src.name || '照片.jpg', stage: 'compress', pct: 0, srcMB: src.size / 1048576, outMB: 0 });
    try {
      const res = await uploadCroppedPhotoPair(src, cropped, (s) => {
        if (alive.current) setUpload({ name: s.name, stage: s.stage === 'compress' ? 'compress' : s.stage === 'upload' ? 'upload' : 'done', pct: s.pct, srcMB: s.srcMB, outMB: s.outMB });
      });
      if (!alive.current) return;
      patch({
        photoMediaId: res.photo.id,
        photoUrl: res.photo.url,
        originalPhotoMediaId: res.original.id,
        originalPhotoUrl: res.original.url,
        art: null,
        photoName: src.name || '照片.jpg',
      });
      toast('照片已上传', 'ok');
    } catch (e) {
      if (alive.current) setUpload(null);
      toast(errMsg(e), 'err');
    }
  };

  /* 选择照片后先 1:1 裁剪，再同时上传裁剪图 + 压缩原图 */
  const photoCrop = usePhotoCrop({ toast, onCropped: (cropped, original) => handleFile(cropped, original) });

  /* ---------- 校验 ---------- */
  const errHtml = (id: string) =>
    errors[id] ? (
      <span className="error-text" id={id + '-err'}>
        <Icon name="alert" size="14px" />
        <span>{errors[id]}</span>
      </span>
    ) : null;

  const fail = (errs: Record<string, string>) => {
    setErrors(errs);
    window.setTimeout(() => {
      const el = bodyRef.current?.querySelector('[aria-invalid="true"]') as HTMLElement | null;
      if (el) el.focus();
    }, 0);
  };

  const attachMedia = (data: Omit<RecSaveData, 'art' | 'photoMediaId'>): RecSaveData => ({
    ...data,
    art: draft.photoMediaId ? null : draft.art,
    photoMediaId: draft.photoMediaId || null,
    photoOriginalMediaId: draft.photoMediaId ? draft.originalPhotoMediaId || null : null,
  });

  const buildRecData = (): RecSaveData | null => {
    const d = draft;
    if (type === 'feed') {
      if (!d.time) {
        fail({ rfTime: '请选择喂养时间' });
        return null;
      }
      const showMl = d.feedType === '母乳' || d.feedType === '配方奶';
      const mlRaw = showMl ? d.ml.trim() : '';
      if (mlRaw !== '' && !(parseFloat(mlRaw) > 0)) {
        fail({ rfMl: '奶量需要是大于 0 的数字' });
        return null;
      }
      const feedType = d.feedType || '配方奶';
      const content = d.content.trim();
      const note = d.note.trim();
      const t = mlRaw !== '' ? feedType + ' ' + parseFloat(mlRaw) + ' ml' : content ? feedType + ' · ' + content : feedType;
      const parts: string[] = [];
      if (content) parts.push('内容：' + content);
      if (note) parts.push(note);
      return attachMedia({ type: 'feed', time: d.time, title: t, detail: parts.join(' · ') });
    }
    if (type === 'sleep') {
      if (!d.start) {
        fail({ rfStart: '请选择开始时间' });
        return null;
      }
      if (!d.end) {
        fail({ rfEnd: '请选择结束时间' });
        return null;
      }
      const range = normalizeSleepRange(TODAY, d.start, d.end);
      if (!range) {
        fail({ rfEnd: '结束时间需要晚于开始时间' });
        return null;
      }
      const dur = range.durationMin;
      const kind = d.kind === '夜睡' ? '夜睡' : '小睡';
      const noteS = d.note.trim();
      return attachMedia({
        type: 'sleep',
        date: range.startDate,
        time: range.startTime,
        title: '睡眠 ' + Math.floor(dur / 60) + ' 小时 ' + (dur % 60) + ' 分钟',
        detail: formatSleepDetail(range, kind, d.wake, noteS),
        sleep: { start: range.startDT, end: range.endDT, kind, wakes: d.wake },
      });
    }
    if (type === 'growth') {
      const h = d.height.trim();
      const w = d.weight.trim();
      const errs: Record<string, string> = {};
      if (!(parseFloat(h) > 0)) errs.rfHeight = '请填写身高，需要是大于 0 的数字';
      if (!(parseFloat(w) > 0)) errs.rfWeight = '请填写体重，需要是大于 0 的数字';
      if (!d.date) errs.rfDate = '请选择日期';
      if (Object.keys(errs).length) {
        fail(errs);
        return null;
      }
      return attachMedia({
        type: 'growth',
        time: nowTime(),
        title: '身高 ' + parseFloat(h) + ' cm · 体重 ' + parseFloat(w) + ' kg',
        detail: d.note.trim() || '记录日期 ' + d.date,
        extra: { height: parseFloat(h), weight: parseFloat(w) },
      });
    }
    if (type === 'diaper') {
      if (!d.time) {
        fail({ rfTime: '请选择时间' });
        return null;
      }
      return attachMedia({ type: 'diaper', time: d.time, title: '拉便', detail: d.note.trim() || '已记录' });
    }
    if (type === 'note') {
      if (!d.time) {
        fail({ rfTime: '请选择时间' });
        return null;
      }
      const content = d.content.trim();
      if (!content) {
        fail({ rfContent: '写点什么再保存吧' });
        return null;
      }
      return attachMedia({ type: 'note', time: d.time, title: '备注', detail: content });
    }
    return null;
  };

  const onSaveClick = async () => {
    if (type === 'tooth') {
      if (toothBusy) return;
      /* 底部主按钮：选中了牙位就先真正写入出牙记录再关闭；没选任何牙位则只是完成并关闭 */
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
      return;
    }
    if (upload && upload.stage !== 'done') {
      toast('照片还在上传中，请稍候或先移除照片', 'info');
      return;
    }
    setErrors({});
    const data = buildRecData();
    if (!data) return;
    onSave(data, editingId);
  };

  const onPickType = (t: RecType) => {
    if (t === type) return;
    if (t === 'milestone') {
      if (editingId) {
        toast('编辑记录时不能切换成里程碑；里程碑请到“里程碑”页记录或管理', 'info');
        return;
      }
      onOpenMilestonePicker();
      return;
    }
    setUpload(null);
    setErrors({});
    setToothSel([]);
    setToothMenuId(null);
    const nextRec = editingId && rec && rec.type === t ? rec : null;
    setType(t);
    setDraft(nextRec ? recDraftFrom(nextRec, baby, t) : recDefaultDraft(t, baby));
  };

  /* ---------- 片段 ---------- */
  const showMl = draft.feedType === '母乳' || draft.feedType === '配方奶';
  const durInfo = draft.start && draft.end ? sleepMinutes(draft.start, draft.end) : null;

  const timeField = (id: string, label: string, value: string, onChange: (v: string) => void) => (
    <div className="field">
      <label htmlFor={id}>
        {label} <span aria-hidden="true">*</span>
      </label>
      <input
        className="input"
        type="time"
        id={id}
        value={value}
        aria-invalid={errors[id] ? 'true' : undefined}
        onChange={(e) => {
          onChange(e.target.value);
          clearErr(id);
        }}
      />
      {errHtml(id)}
    </div>
  );

  const noteTextarea = (ph: string, value: string) => (
    <div className="field">
      <label htmlFor="rfNote">备注</label>
      <textarea className="textarea" id="rfNote" placeholder={ph} value={value} onChange={(e) => patch({ note: e.target.value })} />
    </div>
  );

  const chip = (name: string, val: string, label: string, selected: boolean, onPick: (val: string) => void) => (
    <button key={name + ':' + val} type="button" className="chip" data-rchip={name} data-val={val} aria-pressed={selected} onClick={() => onPick(val)}>
      {label}
    </button>
  );

  const hasMedia = !!(draft.photoMediaId || draft.art) || (!!upload && upload.stage !== 'done');

  const uploadCard = upload ? (
    <div className="media-file">
      <div className="media-file__row">
        <Icon name="image" size="18px" />
        <span className="od-truncate od-fill" style={{ maxWidth: 240 }}>
          {upload.name}
        </span>
        <span className="media-file__size">
          {(upload.stage === 'compress' ? upload.srcMB : upload.outMB || upload.srcMB).toFixed(1)} MB
        </span>
      </div>
      <div className="progress">
        <div className="progress__bar progress__bar--blue" style={{ width: (upload.stage === 'compress' ? 12 : upload.pct) + '%' }} />
      </div>
      <div className="card-sub" role="status" aria-live="polite">
        {upload.stage === 'compress' ? '正在压缩照片…（原文件 ' + upload.srcMB.toFixed(1) + ' MB）' : null}
        {upload.stage === 'upload' ? '正在上传… ' + upload.pct + '%（压缩后 ' + upload.outMB.toFixed(1) + ' MB）' : null}
        {upload.stage === 'done' ? (
          <>
            <b className="ok-color">上传完成</b> · 已压缩到 {upload.outMB.toFixed(1)} MB，将嵌入这条记录显示
          </>
        ) : null}
      </div>
    </div>
  ) : null;

  const mediaField = (
    <div className="field">
      <span className="field-label">照片（可选，嵌入这条记录显示）</span>
      <div className="media-pick">
        <div id="rfMediaPreview" className={draft.photoUrl || draft.art ? 'art-thumb' : 'art-thumb rec-ph'}>
          {draft.photoUrl ? (
            <img className="photo-thumb" src={draft.photoUrl} alt="已选择的照片预览" />
          ) : draft.art ? (
            <Art kind={draft.art} />
          ) : (
            <span className="card-sub" style={{ padding: 18, textAlign: 'center' }}>
              还没有照片
              <br />
              可从电脑选择图片上传，或点“用示例照片”
            </span>
          )}
        </div>
        <div className="media-files" id="rfMediaFiles" aria-live="polite">
          {uploadCard}
        </div>
        <input
          ref={fileRef}
          type="file"
          id="rfMediaFile"
          accept="image/*"
          className="sr-only"
          aria-label="选择照片文件"
          onChange={(e) => {
            photoCrop.open(e.target.files && e.target.files[0]);
            e.target.value = '';
          }}
        />
        <div className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
          <button
            type="button"
            className="btn btn--blue btn--sm"
            id="rfMediaPick"
            disabled={!!upload && upload.stage !== 'done'}
            onClick={() => fileRef.current?.click()}
          >
            <Icon name="upload" size="16px" />
            选择照片
          </button>
          <button
            type="button"
            className="btn btn--sm"
            id="rfMediaSample"
            onClick={() => {
              setUpload(null);
              patch({ art: 'photo', photoMediaId: null, photoUrl: null, originalPhotoMediaId: null, originalPhotoUrl: null, photoName: '示例照片' });
              toast('已放入示例照片', 'info');
            }}
          >
            用示例照片
          </button>
          {hasMedia ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              id="rfMediaClear"
              onClick={() => {
                setUpload(null);
                patch({ art: null, photoMediaId: null, photoUrl: null, originalPhotoMediaId: null, originalPhotoUrl: null, photoName: '' });
                if (fileRef.current) fileRef.current.value = '';
              }}
            >
              移除
            </button>
          ) : null}
        </div>
        <p className="hint" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
          不单独做相册，照片跟着这条记录显示；图片上传前会自动压缩到 ≤ 5 MB。
        </p>
      </div>
    </div>
  );

  let fields: ReactNode = null;
  if (type === 'feed') {
    fields = (
      <>
        <div className="rec-cols">
          {timeField('rfTime', '时间', draft.time, (v) => patch({ time: v }))}
          <div className="field">
            <span className="field-label" id="rfFeedLbl">
              类型 <span aria-hidden="true">*</span>
            </span>
            <div className="chip-row od-cluster" role="group" aria-labelledby="rfFeedLbl" style={{ '--od-gap': '6px' } as CSSProperties}>
              {FEED_TYPES.map((o) => chip('feedType', o, o, o === draft.feedType, (v) => patch({ feedType: v })))}
            </div>
          </div>
        </div>
        <div className="rec-cols">
          <div className="field" id="rfMlField" hidden={!showMl}>
            <label htmlFor="rfMl">奶量（ml，可选）</label>
            <div className="input-group">
              <input
                className="input"
                id="rfMl"
                type="number"
                inputMode="decimal"
                min={1}
                max={500}
                step={5}
                placeholder="例如 120"
                value={draft.ml}
                aria-invalid={errors.rfMl ? 'true' : undefined}
                onChange={(e) => {
                  patch({ ml: e.target.value });
                  clearErr('rfMl');
                }}
              />
              <span className="input-affix">ml</span>
            </div>
            {errHtml('rfMl')}
          </div>
          <div className="field">
            <label htmlFor="rfContent">内容文本（可选）</label>
            <input
              className="input"
              id="rfContent"
              type="text"
              placeholder="例如：南瓜米糊半碗 / 苹果泥"
              value={draft.content}
              onChange={(e) => patch({ content: e.target.value })}
            />
          </div>
        </div>
        {noteTextarea('例如：胃口很好，一口气喝完', draft.note)}
        {mediaField}
      </>
    );
  } else if (type === 'sleep') {
    fields = (
      <>
        <div className="rec-cols">
          <div className="field">
            <label htmlFor="rfStart">
              开始时间 <span aria-hidden="true">*</span>
            </label>
            <input
              className="input"
              type="datetime-local"
              id="rfStart"
              value={draft.start}
              aria-invalid={errors.rfStart ? 'true' : undefined}
              onChange={(e) => {
                patch({ start: e.target.value });
                clearErr('rfStart');
                clearErr('rfEnd');
              }}
            />
            {errHtml('rfStart')}
          </div>
          <div className="field">
            <label htmlFor="rfEnd">
              结束时间 <span aria-hidden="true">*</span>
            </label>
            <input
              className="input"
              type="datetime-local"
              id="rfEnd"
              value={draft.end}
              aria-invalid={errors.rfEnd ? 'true' : undefined}
              onChange={(e) => {
                patch({ end: e.target.value });
                clearErr('rfEnd');
              }}
            />
            {errHtml('rfEnd')}
          </div>
        </div>
        <div className="rec-preview-line" id="rfDur" role="status" aria-live="polite">
          <Icon name="clock" size="16px" />
          <span>
            {durInfo
              ? '时长自动计算：' + Math.floor(durInfo.dur / 60) + ' 小时 ' + (durInfo.dur % 60) + ' 分钟' + (durInfo.cross ? '（跨夜）' : '')
              : '填好开始和结束时间后自动计算时长'}
          </span>
        </div>
        <div className="rec-cols">
          <div className="field">
            <span className="field-label" id="rfSleepLbl">
              睡眠类型
            </span>
            <div className="chip-row od-cluster" role="group" aria-labelledby="rfSleepLbl" style={{ '--od-gap': '6px' } as CSSProperties}>
              {SLEEP_KINDS.map((o) => chip('sleepKind', o.v, o.l, o.v === draft.kind, (v) => patch({ kind: v })))}
            </div>
          </div>
          <div className="field">
            <span className="field-label" id="rfWakeLbl">
              起夜次数
            </span>
            <div className="stepper" role="group" aria-labelledby="rfWakeLbl">
              <button type="button" className="stepper__btn" id="rfWakeMinus" aria-label="减少起夜次数" onClick={() => setDraft((d) => ({ ...d, wake: Math.max(0, Math.min(12, d.wake - 1)) }))}>
                −
              </button>
              <span className="stepper__val od-nowrap" id="rfWakeVal">
                {draft.wake}
              </span>
              <button type="button" className="stepper__btn" id="rfWakePlus" aria-label="增加起夜次数" onClick={() => setDraft((d) => ({ ...d, wake: Math.max(0, Math.min(12, d.wake + 1)) }))}>
                +
              </button>
            </div>
          </div>
        </div>
        {noteTextarea('例如：睡前听了两个故事', draft.note)}
        {mediaField}
      </>
    );
  } else if (type === 'growth') {
    fields = (
      <>
        <div className="rec-cols">
          <div className="field">
            <label htmlFor="rfDate">
              日期 <span aria-hidden="true">*</span>
            </label>
            <input
              className="input"
              type="date"
              id="rfDate"
              value={draft.date}
              max={TODAY}
              aria-invalid={errors.rfDate ? 'true' : undefined}
              onChange={(e) => {
                patch({ date: e.target.value });
                clearErr('rfDate');
              }}
            />
            {errHtml('rfDate')}
          </div>
          <div className="field">
            <label htmlFor="rfHeight">
              身高（cm）<span aria-hidden="true"> *</span>
            </label>
            <div className="input-group">
              <input
                className="input"
                id="rfHeight"
                type="number"
                inputMode="decimal"
                step="0.1"
                min={30}
                max={150}
                placeholder="例如 76.5"
                value={draft.height}
                aria-invalid={errors.rfHeight ? 'true' : undefined}
                onChange={(e) => {
                  patch({ height: e.target.value });
                  clearErr('rfHeight');
                }}
              />
              <span className="input-affix">cm</span>
            </div>
            {errHtml('rfHeight')}
          </div>
        </div>
        <div className="rec-cols">
          <div className="field">
            <label htmlFor="rfWeight">
              体重（kg）<span aria-hidden="true"> *</span>
            </label>
            <div className="input-group">
              <input
                className="input"
                id="rfWeight"
                type="number"
                inputMode="decimal"
                step="0.05"
                min={1.5}
                max={40}
                placeholder="例如 10.2"
                value={draft.weight}
                aria-invalid={errors.rfWeight ? 'true' : undefined}
                onChange={(e) => {
                  patch({ weight: e.target.value });
                  clearErr('rfWeight');
                }}
              />
              <span className="input-affix">kg</span>
            </div>
            {errHtml('rfWeight')}
          </div>
          <div className="field">
            <label htmlFor="rfNote">备注</label>
            <input
              className="input"
              id="rfNote"
              type="text"
              placeholder="例如：社区体检，比上月长高 1.2 cm"
              value={draft.note}
              onChange={(e) => patch({ note: e.target.value })}
            />
          </div>
        </div>
        {mediaField}
      </>
    );
  } else if (type === 'diaper') {
    fields = (
      <>
        <div className="rec-cols">
          {timeField('rfTime', '时间', draft.time, (v) => patch({ time: v }))}
          <div />
        </div>
        {noteTextarea('例如：黄色糊状，量正常', draft.note)}
        {mediaField}
      </>
    );
  } else if (type === 'tooth') {
    fields = (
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
        layout="split"
        toggleErupted
      />
    );
  } else {
    fields = (
      <>
        <div className="rec-cols">
          {timeField('rfTime', '时间', draft.time, (v) => patch({ time: v }))}
          <div />
        </div>
        <div className="field">
          <label htmlFor="rfContent">
            内容 <span aria-hidden="true">*</span>
          </label>
          <textarea
            className="textarea"
            id="rfContent"
            placeholder="今天想记下的小事…"
            value={draft.content}
            aria-invalid={errors.rfContent ? 'true' : undefined}
            onChange={(e) => {
              patch({ content: e.target.value });
              clearErr('rfContent');
            }}
          />
          {errHtml('rfContent')}
        </div>
        {mediaField}
      </>
    );
  }

  return (
    <Dialog
      id="recordDialog"
      open={open}
      onClose={onClose}
      title={title}
      titleId="recordDlgTitle"
      bodyId="recordDlgBody"
      bodyRef={bodyRef}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn--primary" id="recordDlgSave" disabled={isTooth && toothBusy} onClick={() => void onSaveClick()}>
            {isTooth && toothSel.length && !toothBusy ? <Icon name="check" size="17px" /> : null}
            {saveLabel}
          </button>
        </>
      }
    >
      <div className="rec-types" role="radiogroup" aria-label="记录类型">
        {TYPE_KEYS.map((t) => {
          const m = TYPES[t];
          const on = type === t;
          return (
            <button key={t} type="button" className="rec-type" role="radio" aria-checked={on ? 'true' : 'false'} data-rec-type={t} onClick={() => onPickType(t)}>
              <span className={'rec-type__ico tone-' + m.tone}>
                <Icon name={m.icon} size="22px" />
              </span>
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>
      <div className="rec-fields" id="recFields" key={type}>
        {fields}
      </div>
      {isTooth ? null : (
        <div className="rec-note">
          <span>
            <Icon name="info" size="16px" />
          </span>
          <span>{REC_HINTS[type]}</span>
        </div>
      )}
      {photoCrop.dialog}
    </Dialog>
  );
}
