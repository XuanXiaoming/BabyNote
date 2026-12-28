'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Dialog } from '../Dialog';
import { Art, Icon, Mascot } from '../Icon';
import { MS_AGES, TODAY, normalizeTitle, nowTime, type MilestoneItem, type ToastKind } from '@/lib/data';
import { uploadCroppedPhotoPair } from '@/lib/upload-client';
import { apiPatch, errMsg } from '@/lib/client-api';
import { usePhotoCrop } from '@/lib/usePhotoCrop';
import { downloadCardPng } from '@/lib/share-png';

/* ============================================================
   选择要记录的固定里程碑项目
   ============================================================ */

export function MsPickDialog({
  open,
  catalog,
  onClose,
  onPick,
}: {
  open: boolean;
  catalog: MilestoneItem[];
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const todo = catalog.filter((x) => !x.recorded);
  const groups: string[] = [];
  const map: Record<string, MilestoneItem[]> = {};
  todo.forEach((m) => {
    if (!map[m.age]) {
      map[m.age] = [];
      groups.push(m.age);
    }
    map[m.age].push(m);
  });

  return (
    <Dialog
      id="msPickDialog"
      open={open}
      onClose={onClose}
      title="记录哪个里程碑？"
      titleId="msPickTitle"
      width="min(640px, calc(100% - 32px))"
      bodyId="msPickBody"
      footer={
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          取消
        </button>
      }
    >
      {!todo.length ? (
        <div className="empty" style={{ padding: 14 }}>
          <span style={{ width: 150 }} aria-hidden="true">
            <Art kind="balloon" />
          </span>
          <span className="empty__title">全部固定项目都记录过啦</span>
          <span style={{ fontSize: '13.5px' }}>每个里程碑每个宝宝只能记录一次；需要新项目请点“管理项目”。</span>
        </div>
      ) : (
        <>
          <p className="card-sub">已记录的项目不会出现在这里；同一宝宝下每个里程碑只能记录一次。</p>
          {groups.map((age) => (
            <div key={age}>
              <div className="card-sub" style={{ fontWeight: 700, margin: '6px 0 4px', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Icon name="tag" size="14px" />
                {age} · {map[age].length} 项未记录
              </div>
              <div className="backup-list">
                {map[age].map((m) => (
                  <button key={m.id} type="button" className="backup-item" data-ms-pick={m.id} style={{ textAlign: 'left' }} onClick={() => onPick(m.id)}>
                    <span
                      className="backup-item__ico"
                      style={{ background: 'var(--yellow-soft)', color: 'var(--yellow-ink)', fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: 12 }}
                    >
                      {m.age}
                    </span>
                    <span className="backup-item__text">
                      <span className="backup-item__name">{m.title}</span>
                      <span className="backup-item__meta">{m.group} · 只能记录一次</span>
                    </span>
                    <Icon name="chevron-right" size="18px" />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </Dialog>
  );
}

/* ============================================================
   记录里程碑（固定项目 + 仅照片，真实压缩上传 / 用示例照片）
   ============================================================ */

interface MsUploadView {
  name: string;
  stage: 'compress' | 'upload' | 'done';
  pct: number;
  srcMB: number;
  outMB: number;
}

function MsUploadCard({ upload }: { upload: MsUploadView }) {
  return (
    <div className="ms-upload">
      <div className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
        <Icon name="image" size="18px" />
        <span className="od-truncate od-fill" style={{ maxWidth: 200, fontWeight: 700 }}>
          {upload.name}
        </span>
        <span className="card-sub num">{(upload.stage === 'compress' ? upload.srcMB : upload.outMB || upload.srcMB).toFixed(1)} MB</span>
      </div>
      <div className="progress">
        <div className="progress__bar progress__bar--blue" style={{ width: (upload.stage === 'compress' ? 12 : upload.pct) + '%' }} />
      </div>
      <div className="card-sub" role="status" aria-live="polite">
        {upload.stage === 'compress' ? '正在压缩照片…（原文件 ' + upload.srcMB.toFixed(1) + ' MB）' : null}
        {upload.stage === 'upload' ? '正在上传… ' + upload.pct + '%（压缩后 ' + upload.outMB.toFixed(1) + ' MB）' : null}
        {upload.stage === 'done' ? (
          <>
            <b className="ok-color">上传完成</b> · 已压缩到 {upload.outMB.toFixed(1)} MB，仅保存照片
          </>
        ) : null}
      </div>
    </div>
  );
}

export function MsRecordDialog({
  open,
  item,
  onClose,
  onSave,
  toast,
}: {
  open: boolean;
  item: MilestoneItem | null;
  onClose: () => void;
  onSave: (itemId: string, date: string, note: string, art: string | null, photoMediaId: string | null, photoOriginalMediaId: string | null) => void | Promise<void>;
  toast: (msg: string, kind?: ToastKind) => void;
}) {
  const [date, setDate] = useState(TODAY);
  const [dateErr, setDateErr] = useState(false);
  const [note, setNote] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [photoOriginalId, setPhotoOriginalId] = useState<string | null>(null);
  const [art, setArt] = useState<string | null>(null);
  const [upload, setUpload] = useState<MsUploadView | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const hasPhoto = !!(photoUrl || art);

  const handleFile = async (cropped: File | undefined | null, original?: File | null) => {
    if (!cropped) return;
    const src = original || cropped;
    if (!/^image\//.test(src.type || '')) {
      toast('里程碑只能添加图片，请选择 JPG / PNG / WebP 等图片', 'err');
      return;
    }
    setBusy(true);
    setUpload({ name: src.name || '照片.jpg', stage: 'compress', pct: 0, srcMB: src.size / 1048576, outMB: 0 });
    try {
      const res = await uploadCroppedPhotoPair(src, cropped, (st) => {
        if (alive.current) setUpload({ name: st.name, stage: st.stage === 'compress' ? 'compress' : st.stage === 'upload' ? 'upload' : 'done', pct: st.pct, srcMB: st.srcMB, outMB: st.outMB });
      });
      if (!alive.current) return;
      setPhotoUrl(res.photo.url);
      setPhotoId(res.photo.id);
      setPhotoOriginalId(res.original.id);
      setArt(null);
      toast('照片已上传', 'ok');
    } catch (e) {
      if (alive.current) setUpload(null);
      toast(errMsg(e), 'err');
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  /* 选择照片后先 1:1 裁剪，再同时上传裁剪图 + 压缩原图 */
  const photoCrop = usePhotoCrop({ toast, onCropped: (cropped, original) => handleFile(cropped, original) });

  if (!item) return null;

  const onSaveClick = async () => {
    if (savingRef.current) return;
    if (!date) {
      setDateErr(true);
      dateRef.current?.focus();
      return;
    }
    if (busy || (upload && upload.stage !== 'done')) {
      toast('照片还在上传中，请稍候', 'info');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await onSave(item.id, date, note.trim(), photoId ? null : art, photoId, photoId ? photoOriginalId : null);
    } finally {
      savingRef.current = false;
      if (alive.current) setSaving(false);
    }
  };

  return (
    <Dialog
      id="msRecordDialog"
      open={open}
      onClose={onClose}
      title="记录里程碑"
      titleId="msRecTitle"
      width="min(760px, calc(100% - 32px))"
      bodyId="msRecBody"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn--primary" id="msRecSave" disabled={saving || busy} onClick={onSaveClick}>
            <Icon name="check" size="18px" />
            {saving ? '正在保存…' : '保存记录'}
          </button>
        </>
      }
    >
      <div className="card" style={{ background: 'var(--coral-soft)', display: 'grid', gap: 4, padding: '12px 14px' }}>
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
      <div className="cols-2" style={{ gap: 14, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="field">
            <label htmlFor="msRecDate">
              日期 <span aria-hidden="true">*</span>
            </label>
            <input
              ref={dateRef}
              className="input"
              type="date"
              id="msRecDate"
              value={date}
              max={TODAY}
              aria-invalid={dateErr ? 'true' : undefined}
              onChange={(e) => {
                setDate(e.target.value);
                setDateErr(false);
              }}
            />
            {dateErr ? (
              <span className="error-text" id="msRecDate-err">
                <Icon name="alert" size="14px" />
                <span>请选择日期</span>
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="msRecNote">备注</label>
            <textarea className="textarea" id="msRecNote" placeholder="写下当时发生了什么、宝宝是什么反应" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <span className="field-label">照片（可选，仅支持照片）</span>
          <div id="msRecPreview" className={hasPhoto ? 'art-thumb' : 'ms-rec-preview art-thumb'} style={{ display: 'grid', placeItems: 'center' }}>
            {photoUrl ? (
              <img className="photo-thumb" src={photoUrl} alt="已选择的里程碑照片预览" />
            ) : art ? (
              <Art kind={art} />
            ) : (
              <span className="card-sub" style={{ padding: 18, textAlign: 'center' }}>
                还没有照片
                <br />
                可从电脑选择图片上传，或使用示例照片
              </span>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            id="msRecFile"
            accept="image/*"
            className="sr-only"
            aria-label="选择里程碑照片"
            onChange={(e) => {
              photoCrop.open(e.target.files && e.target.files[0]);
              e.target.value = '';
            }}
          />
          <div className="ms-photo-drop" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn--blue btn--sm" id="msRecPick" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Icon name="upload" size="16px" />
              从文件上传照片
            </button>
            <button
              type="button"
              className="btn btn--sm"
              id="msRecSample"
              onClick={() => {
                setUpload(null);
                setPhotoUrl(null);
                setPhotoId(null);
                setPhotoOriginalId(null);
                setArt('balloon');
                toast('已放入示例照片', 'info');
              }}
            >
              用示例照片
            </button>
            {hasPhoto ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                id="msRecClear"
                onClick={() => {
                  setUpload(null);
                  setPhotoUrl(null);
                  setPhotoId(null);
                  setPhotoOriginalId(null);
                  setArt(null);
                  if (fileRef.current) fileRef.current.value = '';
                }}
              >
                移除照片
              </button>
            ) : null}
          </div>
          <div id="msRecFiles" aria-live="polite" style={{ marginTop: 8 }}>
            {upload ? <MsUploadCard upload={upload} /> : null}
          </div>
          <p className="hint" style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 6 }}>
            里程碑只可以添加照片；从电脑选择 JPG / PNG / WebP 等图片文件，上传前自动压缩到 ≤ 5 MB，并显示真实压缩与上传进度。
          </p>
        </div>
      </div>
      <div className="inline-note">
        <span>
          <Icon name="share" size="16px" />
        </span>
        <span>保存后自动写入时间线并标记为“已记录”；同一里程碑不能再次添加。</span>
      </div>
      {photoCrop.dialog}
    </Dialog>
  );
}

/* ============================================================
   管理里程碑项目（增 / 改 / 删，同一宝宝下名称不可重复）
   ============================================================ */

export function MsManageDialog({
  open,
  catalog,
  onClose,
  onAdd,
  onEdit,
  onDelete,
  toast,
}: {
  open: boolean;
  catalog: MilestoneItem[];
  onClose: () => void;
  onAdd: (title: string, age: string) => void;
  onEdit: (id: string, title: string, age: string) => void;
  onDelete: (id: string) => void;
  toast: (msg: string, kind?: ToastKind) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAge, setNewAge] = useState('12 月');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAge, setEditAge] = useState('1 月');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const newRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLInputElement>(null);

  /* 每次打开时重置编辑状态 */
  useEffect(() => {
    if (open) {
      setAdding(false);
      setEditingId(null);
      setDeletingId(null);
      setNewTitle('');
      setNewAge('12 月');
    }
  }, [open]);

  useEffect(() => {
    if (adding) newRef.current?.focus();
  }, [adding]);
  useEffect(() => {
    if (editingId) editRef.current?.focus();
  }, [editingId]);

  const titleTaken = (title: string, exceptId: string | null) => {
    const key = normalizeTitle(title);
    return catalog.some((x) => x.id !== exceptId && normalizeTitle(x.title) === key);
  };

  const submitAdd = () => {
    const title = newTitle.trim();
    if (!title) {
      toast('请填写项目名称', 'err');
      newRef.current?.focus();
      return;
    }
    if (titleTaken(title, null)) {
      toast('已经有「' + title + '」这个项目了，不能重复添加', 'err');
      newRef.current?.focus();
      return;
    }
    onAdd(title, newAge);
    setAdding(false);
    setNewTitle('');
    setNewAge('12 月');
  };

  const submitEdit = (id: string) => {
    const title = editTitle.trim();
    if (!title) {
      toast('项目名称不能为空', 'err');
      editRef.current?.focus();
      return;
    }
    if (titleTaken(title, id)) {
      toast('已经有同名项目了，不能重复', 'err');
      editRef.current?.focus();
      return;
    }
    onEdit(id, title, editAge);
    setEditingId(null);
  };

  const doneN = catalog.filter((x) => x.recorded).length;

  return (
    <Dialog
      id="msManageDialog"
      open={open}
      onClose={onClose}
      title="管理里程碑项目"
      titleId="msManageTitle"
      width="min(780px, calc(100% - 32px))"
      headExtra={
        <span className="badge badge--y" id="msManageCount">
          {catalog.length} 项 · 已记录 {doneN}
        </span>
      }
      bodyId="msManageBody"
      footer={
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          关闭
        </button>
      }
    >
      <p className="card-sub">
        默认 24 项来自《0-6 岁儿童发育行为评估表》社交行为列；同一宝宝下名称不能重复。已记录的项目也可以改名或删除，删除时会同时移除它的里程碑记录并恢复为未记录。
      </p>
      {adding ? (
        <div className="ms-upload">
          <b className="card-sub" style={{ fontWeight: 700 }}>
            添加固定项目
          </b>
          <div className="ms-manage__row">
            <input
              ref={newRef}
              className="input"
              id="msNewTitle"
              type="text"
              maxLength={30}
              placeholder="例如：会自己刷牙"
              aria-label="新项目名称"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitAdd();
                }
              }}
            />
            <select className="select" id="msNewAge" aria-label="对应月龄" value={newAge} onChange={(e) => setNewAge(e.target.value)}>
              {MS_AGES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <span className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
              <button type="button" className="btn btn--primary btn--sm" id="msNewSave" onClick={submitAdd}>
                <Icon name="check" size="15px" />
                添加
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAdding(false)}>
                取消
              </button>
            </span>
          </div>
        </div>
      ) : (
        <div>
          <button
            type="button"
            className="btn btn--blue btn--sm"
            id="msNewOpen"
            onClick={() => {
              setNewTitle('');
              setNewAge('12 月');
              setAdding(true);
              setEditingId(null);
              setDeletingId(null);
            }}
          >
            <Icon name="plus" size="16px" />
            添加固定项目
          </button>
        </div>
      )}
      <div className="ms-manage">
        {!catalog.length ? (
          <div className="empty" style={{ padding: 20 }}>
            <span className="empty__title">还没有项目</span>
          </div>
        ) : (
          catalog.map((m) => {
            if (editingId === m.id) {
              return (
                <div key={m.id} className="ms-manage__row">
                  <input
                    ref={editRef}
                    className="input"
                    type="text"
                    maxLength={30}
                    data-edit-title={m.id}
                    aria-label="修改项目名称"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        submitEdit(m.id);
                      }
                    }}
                  />
                  <select
                    className="select"
                    data-edit-age={m.id}
                    aria-label="修改对应月龄"
                    value={editAge}
                    onChange={(e) => setEditAge(e.target.value)}
                  >
                    {MS_AGES.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                  <span className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
                    <button type="button" className="btn btn--primary btn--sm" data-ms-save={m.id} onClick={() => submitEdit(m.id)}>
                      保存
                    </button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditingId(null)}>
                      取消
                    </button>
                  </span>
                </div>
              );
            }
            return (
              <div key={m.id} className="ms-manage__row" style={{ gridTemplateColumns: 'minmax(0,1fr) auto auto' }}>
                <span style={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{m.title}</span>
                <span className="od-cluster" style={{ '--od-gap': '6px', flex: 'none' } as CSSProperties}>
                  <span className="badge badge--y">{m.age}</span>
                  {m.recorded ? (
                    <span className="badge badge--m">
                      <Icon name="check" size="12px" />
                      已记录
                    </span>
                  ) : (
                    <span className="badge badge--muted">未记录</span>
                  )}
                </span>
                {deletingId === m.id ? (
                  <span className="od-cluster" style={{ '--od-gap': '6px', flex: 'none' } as CSSProperties}>
                    <button type="button" className="btn btn--danger btn--sm" data-ms-del-ok={m.id} onClick={() => onDelete(m.id)}>
                      {m.recorded ? '确认删除（含记录）' : '确认删除'}
                    </button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDeletingId(null)}>
                      取消
                    </button>
                  </span>
                ) : (
                  <span className="od-cluster" style={{ '--od-gap': '2px', flex: 'none' } as CSSProperties}>
                    <button
                      type="button"
                      className="icon-btn icon-btn--plain"
                      data-ms-edit={m.id}
                      aria-label={'编辑「' + m.title + '」'}
                      onClick={() => {
                        setEditingId(m.id);
                        setEditTitle(m.title);
                        setEditAge(m.age);
                        setAdding(false);
                        setDeletingId(null);
                      }}
                    >
                      <Icon name="pencil" size="17px" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--plain"
                      data-ms-del={m.id}
                      aria-label={'删除「' + m.title + '」'}
                      style={{ color: 'var(--danger)' }}
                      onClick={() => {
                        setDeletingId(m.id);
                        setEditingId(null);
                      }}
                    >
                      <Icon name="trash" size="17px" />
                    </button>
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </Dialog>
  );
}

/* ============================================================
   里程碑详情（可切换到编辑模式：照片 / 日期 / 时间 / 备注；点「分享」跳转到分享卡片窗口）
   ============================================================ */

export function MsDetailDialog({
  open,
  item,
  babyName,
  onClose,
  onShare,
  onSaved,
  onClear,
  toast,
}: {
  open: boolean;
  item: MilestoneItem | null;
  babyName: string;
  onClose: () => void;
  onShare: (item: MilestoneItem) => void;
  onSaved?: () => Promise<void> | void;
  onClear?: (item: MilestoneItem) => void;
  toast?: (msg: string, kind?: ToastKind) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [date, setDate] = useState(TODAY);
  const [note, setNote] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [originalPhotoUrl, setOriginalPhotoUrl] = useState<string | null>(null);
  const [originalPhotoId, setOriginalPhotoId] = useState<string | null>(null);
  const [art, setArt] = useState<string | null>(null);
  const [formErr, setFormErr] = useState('');
  const [uploading, setUploading] = useState(false);
  const msFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && item) {
      setEditing(false);
      setSaving(false);
      setFormErr('');
      setUploading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id]);

  const msCrop = usePhotoCrop({
    toast,
    onCropped: async (cropped, original) => {
      setUploading(true);
      try {
        const res = await uploadCroppedPhotoPair(original, cropped);
        setPhotoUrl(res.photo.url);
        setPhotoId(res.photo.id);
        setOriginalPhotoUrl(res.original.url);
        setOriginalPhotoId(res.original.id);
        setArt(null);
        setFormErr('');
      } finally {
        setUploading(false);
      }
    },
  });

  const startEdit = () => {
    if (!item) return;
    setDate(item.date || TODAY);
    setNote(item.note || '');
    setPhotoUrl(item.photo || null);
    setPhotoId(item.photoId || null);
    setOriginalPhotoUrl(item.photoOriginal || null);
    setOriginalPhotoId(item.photoOriginalId || null);
    setArt(item.photo || item.photoOriginal ? null : item.media || null);
    setFormErr('');
    setUploading(false);
    setEditing(true);
  };

  const cancelEdit = () => {
    if (saving || uploading) return;
    setEditing(false);
    setFormErr('');
  };

  const saveEdit = async () => {
    if (!item || saving) return;
    if (uploading) {
      setFormErr('照片还在上传中，请稍候');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormErr('请选择日期');
      return;
    }
    if (date > TODAY) {
      setFormErr('日期不能晚于今天');
      return;
    }
    setSaving(true);
    setFormErr('');
    try {
      await apiPatch('/api/milestones/' + item.id, {
        date,
        note: note.trim(),
        photoMediaId: photoId,
        photoOriginalMediaId: photoId ? originalPhotoId : null,
        art,
      });
      await onSaved?.();
      setSaving(false);
      setEditing(false);
      toast?.('里程碑已更新', 'ok');
    } catch (e) {
      setSaving(false);
      const msg = errMsg(e);
      setFormErr(msg);
      toast?.(msg, 'err');
    }
  };

  if (!item) return null;

  /* 详情 / 编辑预览显示原图（旧数据无原图时回退显示裁剪图） */
  const shownPhoto = editing ? originalPhotoUrl || photoUrl : item.photoOriginal || item.photo;
  const shownArt = editing ? (photoUrl || originalPhotoUrl ? null : art) : item.photo || item.photoOriginal ? null : item.media;
  const hasShownMedia = !!(shownPhoto || shownArt);

  return (
    <Dialog
      id="msDialog"
      open={open}
      onClose={editing ? cancelEdit : onClose}
      title={editing ? '编辑里程碑' : '里程碑详情'}
      titleId="msDlgTitle"
      bodyId="msDlgBody"
      footerId="msDlgFoot"
      footer={
        editing ? (
          <>
            <button type="button" className="btn btn--ghost" disabled={saving || uploading} onClick={cancelEdit}>
              取消
            </button>
            <button type="button" className="btn btn--primary" id="msDlgSave" disabled={saving || uploading} onClick={() => void saveEdit()}>
              {saving ? (
                <span className="spin" style={{ display: 'inline-flex' }}>
                  <Icon name="refresh" size="18px" />
                </span>
              ) : (
                <Icon name="check" size="18px" />
              )}
              {saving ? '保存中…' : '保存修改'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              关闭
            </button>
            <button type="button" className="btn btn--ghost" id="msDlgEditBtn" onClick={startEdit}>
              <Icon name="pencil" size="17px" />
              编辑
            </button>
            <button type="button" className="btn btn--primary" id="msShareBtn" onClick={() => onShare(item)}>
              <Icon name="share" size="18px" />
              分享
            </button>
          </>
        )
      }
    >
      <div style={{ display: 'grid', gap: 10 }}>
        {hasShownMedia ? (
          <div className="art-thumb ms-detail-media">
            {shownPhoto ? (
              <img className="photo-thumb" src={shownPhoto} alt={item.title + ' 的照片'} />
            ) : (
              <Art kind={shownArt as string} />
            )}
          </div>
        ) : (
          <div className="card" style={{ display: 'grid', justifyItems: 'center', gap: 4, padding: 18, textAlign: 'center' }}>
            <Mascot kind="rabbit" size={76} />
            <b className="hand" style={{ fontSize: 18 }}>
              还没有照片
            </b>
            <span className="card-sub">{editing ? '可点下方“添加照片”从电脑选择图片。' : '点「分享」后卡片会留白并提示“去拍一张”。'}</span>
          </div>
        )}
        {editing ? (
          <>
            <div className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
              <button type="button" className="btn btn--blue btn--sm" id="msDlgPhotoPick" disabled={uploading || saving} onClick={() => msFileRef.current?.click()}>
                <Icon name="upload" size="16px" />
                {uploading ? '上传中…' : hasShownMedia ? '更换照片' : '添加照片'}
              </button>
              {hasShownMedia ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  id="msDlgPhotoClear"
                  disabled={uploading || saving}
                  onClick={() => {
                    setPhotoUrl(null);
                    setPhotoId(null);
                    setOriginalPhotoUrl(null);
                    setOriginalPhotoId(null);
                    setArt(null);
                  }}
                >
                  移除照片
                </button>
              ) : null}
              <input
                ref={msFileRef}
                type="file"
                accept="image/*"
                className="sr-only"
                aria-label="选择里程碑照片"
                onChange={(e) => {
                  msCrop.open(e.target.files && e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="msDlgDate">
                日期 <span aria-hidden="true">*</span>
              </label>
              <input className="input" type="date" id="msDlgDate" max={TODAY} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="msDlgNote">备注</label>
              <textarea
                className="textarea"
                id="msDlgNote"
                maxLength={300}
                placeholder="写下当时发生了什么、宝宝是什么反应"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            {formErr ? (
              <span className="error-text">
                <Icon name="alert" size="14px" />
                <span>{formErr}</span>
              </span>
            ) : null}
            <p className="card-sub">保存后同步更新里程碑与时间线里的记录；照片会先按 1:1 裁剪，日期不能晚于今天。</p>
            <div className="od-cluster" style={{ '--od-gap': '8px', alignItems: 'center' } as CSSProperties}>
              <button type="button" className="btn btn--danger btn--sm" id="msDlgClear" disabled={saving || uploading} onClick={() => onClear?.(item)}>
                <Icon name="trash" size="15px" />
                清除记录
              </button>
              <span className="card-sub">保留这个里程碑卡片，清空照片、日期时间与备注，时间线对应记录一并删除。</span>
            </div>
          </>
        ) : (
          <>
            <div className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
              <span className="badge badge--y">{item.age}</span>
              <span className="badge badge--muted">{item.group}</span>
              <span className="badge badge--m">
                <Icon name="check" size="12px" />
                已记录
              </span>
            </div>
            <h4 className="hand" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3 }}>
              {item.title}
            </h4>
            <span className="badge badge--muted num" style={{ width: 'max-content' }}>
              {item.date} · {babyName}
            </span>
            <div className="card card--flat">
              <p style={{ fontSize: 14.5, lineHeight: 1.7, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{item.note || '暂无备注'}</p>
            </div>
            <p className="card-sub">同一个里程碑每个宝宝只记录一次；点下方或右上角「分享」查看分享卡片并保存 PNG。</p>
          </>
        )}
      </div>
      {msCrop.dialog}
    </Dialog>
  );
}
