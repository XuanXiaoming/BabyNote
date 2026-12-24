'use client';

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, Mascot } from './Icon';
import { Lightbox } from './Lightbox';
import { AvatarCropDialog } from './AvatarCropDialog';
import { apiDelete, apiPatch, apiPost, errMsg } from '@/lib/client-api';
import { processAndUploadPhoto, uploadMedia } from '@/lib/upload-client';
import type { ApiBabyDetail, ApiDoc } from '@/lib/api-types';
import type { ToastKind } from '@/lib/data';

const BLOOD_OPTIONS: { v: string; l: string }[] = [
  { v: '', l: '未知' },
  { v: 'A', l: 'A 型' },
  { v: 'B', l: 'B 型' },
  { v: 'AB', l: 'AB 型' },
  { v: 'O', l: 'O 型' },
];
const GENDER_OPTIONS: { v: string; l: string }[] = [
  { v: '', l: '不填' },
  { v: '男', l: '男' },
  { v: '女', l: '女' },
];

/** 拆文件扩展名（仅最后一个 .xxx） */
function splitExt(name: string): { base: string; ext: string } {
  const m = /^(.*?)(\.[a-z0-9]{1,8})$/i.exec(name || '');
  return m ? { base: m[1], ext: m[2].toLowerCase() } : { base: name || '', ext: '' };
}

/** 重要资料显示名 = 名称本体 + 原文件后缀（更名不改变后缀） */
function docBase(doc: ApiDoc): string {
  const ext = doc.ext || '';
  let t = (doc.title || '').trim();
  if (ext && t.toLowerCase().endsWith(ext.toLowerCase())) t = t.slice(0, -ext.length).trim();
  if (!t) t = splitExt(doc.originalName || '').base.trim();
  return t || '未命名资料';
}
function docName(doc: ApiDoc): string {
  return docBase(doc) + (doc.ext || '');
}
function fmtSize(n: number): string {
  if (!n) return '';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}
function extLabel(ext: string): string {
  const t = (ext || '').replace('.', '').toUpperCase();
  return t ? t.slice(0, 4) : 'FILE';
}
function sanitizeTitle(raw: string): string {
  return raw.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
}

interface BabyProfileProps {
  mode: 'desktop' | 'mobile';
  /** null 表示新建第一个 / 新宝宝档案 */
  baby: ApiBabyDetail | null;
  today: string;
  onBack: () => void;
  /** 保存成功后调用（newBaby 为 true 表示刚创建） */
  onSaved: (babyId: string, isNew: boolean) => void | Promise<void>;
  /** 删除宝宝后调用 */
  onDeleted: () => void | Promise<void>;
  toast: (msg: string, kind?: ToastKind) => void;
}

/**
 * 宝宝档案页（桌面端为工作台内一页，手机端为全屏层）：
 * 编辑头像（上传 + 裁剪，未上传时按性别显示默认小熊 / 小兔）、昵称、性别、出生日期、血型；
 * 管理出生证明等重要资料（图片 / PDF / 文档等任意文件，横向列表支持查看、更名、删除）；底部可删除宝宝。
 */
export function BabyProfile({ mode, baby, today, onBack, onSaved, onDeleted, toast }: BabyProfileProps) {
  const isNew = !baby;
  const [name, setName] = useState(baby?.name || '');
  const [gender, setGender] = useState(baby?.gender || '');
  const [bloodType, setBloodType] = useState(baby?.bloodType || '');
  const [birthDate, setBirthDate] = useState(baby?.birthDate || '');
  /* 内置涂鸦头像不再手选：默认男宝（及不填）小熊、女宝小兔 */
  const avatarArt: 'bear' | 'rabbit' = gender === '女' ? 'rabbit' : 'bear';
  const [avatarMediaId, setAvatarMediaId] = useState<string | null>(baby?.avatarMediaId || null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(baby?.avatarUrl || null);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [docs, setDocs] = useState<ApiDoc[]>(baby?.docs || []);
  const [docTitle, setDocTitle] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [docDelId, setDocDelId] = useState<string | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameBase, setRenameBase] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const birthRef = useRef<HTMLInputElement>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const docFileRef = useRef<HTMLInputElement>(null);

  const closeCrop = () => {
    setCropSrc((cur) => {
      if (cur) {
        try {
          URL.revokeObjectURL(cur);
        } catch {
          /* ignore */
        }
      }
      return null;
    });
  };

  /* 选择头像图片后先进入裁剪弹窗，确认裁剪并上传（已存在档案时立即保存头像，不依赖“保存修改”） */
  const pickAvatar = (file: File | null | undefined) => {
    if (!file) return;
    const looksImage = /^image\//.test(file.type || '') || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name || '');
    if (!looksImage) {
      toast('请选择图片文件作为头像', 'err');
      return;
    }
    const url = URL.createObjectURL(file);
    setCropSrc(url);
  };

  const applyAvatar = async (blob: Blob) => {
    setAvatarBusy(true);
    try {
      const res = await uploadMedia(blob, 'avatar.jpg');
      if (!isNew && baby) {
        try {
          await apiPatch('/api/babies/' + baby.id, { avatarMediaId: res.id });
        } catch (e) {
          throw e;
        }
        setAvatarMediaId(res.id);
        setAvatarUrl(res.url);
        closeCrop();
        toast('头像已更新', 'ok');
        await onSaved(baby.id, false);
      } else {
        setAvatarMediaId(res.id);
        setAvatarUrl(res.url);
        closeCrop();
        toast('头像已选好，点“创建宝宝档案”后生效', 'info');
      }
    } catch (e) {
      toast(errMsg(e), 'err');
      throw e;
    } finally {
      setAvatarBusy(false);
    }
  };

  const removeAvatar = async () => {
    if (avatarBusy) return;
    if (isNew || !baby) {
      setAvatarMediaId(null);
      setAvatarUrl(null);
      return;
    }
    setAvatarBusy(true);
    try {
      await apiPatch('/api/babies/' + baby.id, { avatarMediaId: null });
      setAvatarMediaId(null);
      setAvatarUrl(null);
      toast('已移除头像照片，改用默认涂鸦头像', 'info');
      await onSaved(baby.id, false);
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setAvatarBusy(false);
    }
  };

  const save = async () => {
    if (saving) return;
    const nm = name.trim();
    if (!nm) {
      toast('请填写宝宝昵称', 'err');
      nameRef.current?.focus();
      return;
    }
    if (!birthDate) {
      toast('请选择出生日期', 'err');
      birthRef.current?.focus();
      return;
    }
    if (birthDate > today) {
      toast('出生日期不能晚于今天', 'err');
      birthRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      if (isNew) {
        const r = await apiPost<{ baby: { id: string } }>('/api/babies', { name: nm, gender, bloodType, birthDate, avatarArt });
        if (avatarMediaId) await apiPatch('/api/babies/' + r.baby.id, { avatarMediaId });
        toast('已创建「' + nm + '」的档案', 'ok');
        await onSaved(r.baby.id, true);
      } else {
        await apiPatch('/api/babies/' + baby!.id, { name: nm, gender, bloodType, birthDate, avatarArt, avatarMediaId });
        toast('档案已保存', 'ok');
        await onSaved(baby!.id, false);
      }
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setSaving(false);
    }
  };

  /* 重要资料：图片先压缩再上传；PDF / 文档 / 表格 / 压缩包等任意文件原样上传 */
  const addDoc = async (file: File | null | undefined) => {
    if (!file || !baby) return;
    const looksImage = file.type
      ? /^image\/(jpeg|png|webp|gif|bmp|heic|heif)$/i.test(file.type)
      : /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name || '');
    setDocBusy(true);
    try {
      const up = looksImage ? await processAndUploadPhoto(file) : await uploadMedia(file, file.name || '资料');
      const fromName = sanitizeTitle(splitExt(file.name || '').base);
      const typed = sanitizeTitle(docTitle);
      const title = (typed || fromName || '未命名资料').slice(0, 30);
      const r = await apiPost<{ doc: ApiDoc }>('/api/babies/' + baby.id + '/docs', { title, mediaId: up.id });
      setDocs((list) => [...list, r.doc]);
      setDocTitle('');
      toast('已添加「' + docName(r.doc) + '」', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setDocBusy(false);
    }
  };

  const startRename = (doc: ApiDoc) => {
    setDocDelId(null);
    setRenameId(doc.id);
    setRenameBase(docBase(doc));
  };
  const cancelRename = () => {
    setRenameId(null);
    setRenameBase('');
  };
  const commitRename = async (doc: ApiDoc) => {
    const ext = doc.ext || '';
    let base = sanitizeTitle(renameBase).slice(0, 40);
    if (ext && base.toLowerCase().endsWith(ext.toLowerCase())) base = base.slice(0, -ext.length).trim();
    base = base.slice(0, 30);
    if (!base) {
      toast('名称不能为空', 'err');
      return;
    }
    if (base === docBase(doc)) {
      cancelRename();
      return;
    }
    try {
      const r = await apiPatch<{ ok: boolean; title?: string }>('/api/docs/' + doc.id, { title: base });
      const nt = typeof r.title === 'string' ? r.title : base;
      setDocs((list) => list.map((d) => (d.id === doc.id ? { ...d, title: nt || base } : d)));
      cancelRename();
      toast('已更名为「' + (nt || base) + ext + '」', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const viewDoc = (doc: ApiDoc) => {
    const name = docName(doc);
    if (doc.isImage) {
      setZoom({ src: doc.url, alt: name });
      return;
    }
    /* PDF / 文本在新标签页直接预览；其余文件由服务端按附件返回（浏览器自动下载） */
    const a = document.createElement('a');
    a.href = doc.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const deleteDoc = async (doc: ApiDoc) => {
    try {
      await apiDelete('/api/docs/' + doc.id);
      setDocs((list) => list.filter((d) => d.id !== doc.id));
      setDocDelId(null);
      if (renameId === doc.id) cancelRename();
      toast('已删除「' + docName(doc) + '」，对应文件已一起删除', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const deleteBaby = async () => {
    if (!baby || deleting) return;
    setDeleting(true);
    try {
      await apiDelete('/api/babies/' + baby.id);
      toast('已删除宝宝「' + baby.name + '」及其全部记录与图片', 'info');
      await onDeleted();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setDeleting(false);
    }
  };

  const basicCard = (
    <section className="card set-card profile-card">
      <h3>
        <Icon name="baby" size="20px" />
        基本信息
      </h3>
      <div className="profile-avatar-row">
        <span className="profile-avatar" aria-hidden="true">
          {avatarUrl ? <img src={avatarUrl} alt="宝宝头像" /> : <Mascot kind={avatarArt} size={92} />}
        </span>
        <div className="profile-avatar-actions">
          <span className="field-label">宝宝头像</span>
          <div className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
            <button type="button" className="btn btn--blue btn--sm" disabled={avatarBusy} onClick={() => avatarFileRef.current?.click()}>
              {avatarBusy ? (
                <span className="spin" style={{ display: 'inline-flex' }}>
                  <Icon name="refresh" size="15px" />
                </span>
              ) : (
                <Icon name="camera" size="16px" />
              )}
              {avatarBusy ? '上传中…' : '上传照片'}
            </button>
            {avatarUrl ? (
              <button type="button" className="btn btn--ghost btn--sm" disabled={avatarBusy} onClick={() => void removeAvatar()}>
                移除照片
              </button>
            ) : null}
          </div>
          <span className="card-sub">选择图片后可拖动裁剪；未上传照片时按性别显示默认涂鸦头像（男宝小熊 / 女宝小兔）。</span>
          <input
            ref={avatarFileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="选择头像照片"
            onChange={(e) => {
              pickAvatar(e.target.files && e.target.files[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="profileName">
          昵称 <span aria-hidden="true">*</span>
        </label>
        <input
          ref={nameRef}
          className="input"
          id="profileName"
          type="text"
          maxLength={20}
          placeholder="例如：宝宝 / 小宝"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="profile-cols">
        <div className="field">
          <label htmlFor="profileGender">性别</label>
          <select className="select" id="profileGender" value={gender} onChange={(e) => setGender(e.target.value)}>
            {GENDER_OPTIONS.map((o) => (
              <option key={o.v} value={o.v}>
                {o.l}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="profileBlood">血型</label>
          <select className="select" id="profileBlood" value={bloodType} onChange={(e) => setBloodType(e.target.value)}>
            {BLOOD_OPTIONS.map((o) => (
              <option key={o.v} value={o.v}>
                {o.l}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="profileBirth">
            出生日期 <span aria-hidden="true">*</span>
          </label>
          <input ref={birthRef} className="input" id="profileBirth" type="date" max={today} value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
        </div>
      </div>
      <p className="card-sub">月龄由出生日期自动计算，并用于疫苗接种计划日期与排序。</p>
      {mode === 'desktop' ? (
        <div className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
          <button type="button" className="btn btn--primary" id="profileSave" disabled={saving} onClick={save}>
            {saving ? (
              <span className="spin" style={{ display: 'inline-flex' }}>
                <Icon name="refresh" size="17px" />
              </span>
            ) : (
              <Icon name="check" size="18px" />
            )}
            {saving ? '保存中…' : isNew ? '创建宝宝档案' : '保存修改'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={onBack}>
            返回
          </button>
        </div>
      ) : null}
    </section>
  );

  const docsCard = (
    <section className="card set-card profile-card">
      <h3>
        <Icon name="file" size="20px" />
        重要资料
        <span className="badge badge--muted">{docs.length} 份</span>
      </h3>
      <p className="card-sub">出生证明、疫苗本、医保卡等重要资料，支持图片与 PDF、Word、Excel、文本、压缩包等文件。</p>
      {isNew ? (
        <div className="inline-note">
          <span>
            <Icon name="info" size="16px" />
          </span>
          <span>先点“创建宝宝档案”保存，之后就可以在这里添加出生证明等资料。</span>
        </div>
      ) : (
        <>
          <div className="profile-doc-add">
            <input
              className="input"
              type="text"
              maxLength={30}
              placeholder="资料名称（可选），例如：出生证明"
              aria-label="新资料名称"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
            />
            <button type="button" className="btn btn--blue btn--sm" disabled={docBusy} onClick={() => docFileRef.current?.click()}>
              {docBusy ? (
                <span className="spin" style={{ display: 'inline-flex' }}>
                  <Icon name="refresh" size="15px" />
                </span>
              ) : (
                <Icon name="upload" size="16px" />
              )}
              {docBusy ? '上传中…' : '上传文件'}
            </button>
            <input
              ref={docFileRef}
              type="file"
              className="sr-only"
              aria-label="选择重要资料文件"
              onChange={(e) => {
                addDoc(e.target.files && e.target.files[0]);
                e.target.value = '';
              }}
            />
          </div>
          {docs.length ? (
            <div className="doc-list">
              {docs.map((doc) => {
                const name = docName(doc);
                const renaming = renameId === doc.id;
                const meta = [doc.isImage ? '图片' : extLabel(doc.ext) + ' 文件', fmtSize(doc.size), (doc.createdAt || '').slice(0, 10)].filter(Boolean).join(' · ');
                return (
                  <div className="doc-row-wrap" key={doc.id}>
                    <div className="doc-row">
                      <button type="button" className="doc-row__thumb" onClick={() => viewDoc(doc)} aria-label={'查看 ' + name} title="查看">
                        {doc.isImage ? (
                          <img src={doc.url} alt={name} loading="lazy" />
                        ) : (
                          <span className="doc-row__file" aria-hidden="true">
                            <Icon name="file" size="20px" />
                            <b>{extLabel(doc.ext)}</b>
                          </span>
                        )}
                      </button>
                      <div className="doc-row__main">
                        {renaming ? (
                          <div className="doc-row__rename">
                            <input
                              className="input"
                              type="text"
                              maxLength={30}
                              autoFocus
                              value={renameBase}
                              aria-label="新名称（不含后缀）"
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) => setRenameBase(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void commitRename(doc);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  cancelRename();
                                }
                              }}
                            />
                            <span className="doc-row__ext" title="文件后缀不可修改">{doc.ext || ''}</span>
                          </div>
                        ) : (
                          <>
                            <span className="doc-row__name" title={name}>
                              {name}
                            </span>
                            <span className="doc-row__meta">{meta}</span>
                          </>
                        )}
                      </div>
                      <div className="doc-row__actions">
                        {renaming ? (
                          <>
                            <button type="button" className="icon-btn doc-act" aria-label="保存名称" title="保存" onClick={() => void commitRename(doc)}>
                              <Icon name="check" size="17px" />
                            </button>
                            <button type="button" className="icon-btn doc-act" aria-label="取消更名" title="取消" onClick={cancelRename}>
                              <Icon name="close" size="17px" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="icon-btn doc-act" aria-label={'查看 ' + name} title="查看" onClick={() => viewDoc(doc)}>
                              <Icon name="eye" size="18px" />
                            </button>
                            <button type="button" className="icon-btn doc-act" aria-label={'更名 ' + name} title="更名" onClick={() => startRename(doc)}>
                              <Icon name="pencil" size="17px" />
                            </button>
                            <button type="button" className="icon-btn doc-act doc-act--danger" aria-label={'删除 ' + name} title="删除" onClick={() => setDocDelId(doc.id)}>
                              <Icon name="trash" size="17px" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {docDelId === doc.id ? (
                      <div className="doc-row__confirm">
                        <span>删除「{name}」？对应文件会一起删除，无法恢复。</span>
                        <div className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
                          <button type="button" className="btn btn--danger btn--sm" onClick={() => void deleteDoc(doc)}>
                            确认删除
                          </button>
                          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDocDelId(null)}>
                            取消
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty" style={{ padding: '18px 12px' }}>
              <span style={{ width: 110 }} aria-hidden="true">
                <Mascot kind="rabbit" size={84} />
              </span>
              <span className="empty__title">还没有重要资料</span>
              <span style={{ fontSize: 13 }}>填好名称（可选），点“上传文件”添加出生证明、疫苗本等资料。</span>
            </div>
          )}
        </>
      )}
    </section>
  );

  const dangerCard = baby ? (
    <section className="card profile-danger">
      <h3>
        <Icon name="alert" size="20px" />
        删除宝宝
      </h3>
      {!confirmDelete ? (
        <>
          <p className="card-sub">删除后会同时移除该宝宝的全部记录、里程碑、出牙记录、疫苗、头像与重要资料文件，且无法恢复（只能从旧备份找回）。</p>
          <div>
            <button type="button" className="btn btn--danger btn--sm" id="babyDeleteBtn" onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" size="15px" />
              删除宝宝档案
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="inline-note">
            <span>
              <Icon name="alert" size="16px" />
            </span>
            <span>
              确认删除「{baby.name}」？它的全部记录、里程碑、疫苗、{docs.length} 份重要资料和头像照片会一起从数据库与磁盘删除。
            </span>
          </div>
          <div className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
            <button type="button" className="btn btn--danger btn--sm" id="babyDeleteConfirm" disabled={deleting} onClick={deleteBaby}>
              {deleting ? '删除中…' : '确认删除'}
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmDelete(false)}>
              先不删
            </button>
          </div>
        </>
      )}
    </section>
  ) : null;

  const lightbox = <Lightbox src={zoom ? zoom.src : null} alt={zoom?.alt} onClose={() => setZoom(null)} />;
  const cropDialog = <AvatarCropDialog open={!!cropSrc} src={cropSrc} onCancel={closeCrop} onConfirm={applyAvatar} />;

  if (mode === 'mobile') {
    const body: ReactNode = (
      <div className="form-body profile-body profile-body--mobile">
        {basicCard}
        {docsCard}
        {dangerCard}
        <p className="card-sub" style={{ textAlign: 'center' }}>
          宝宝档案 · 头像、出生日期与血型用于月龄计算和疫苗接种计划
        </p>
      </div>
    );
    return (
      <>
        <div className="layer layer--full" id="babyProfileLayer">
          <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="babyProfileTitle">
            <div className="sheet-head" style={{ paddingTop: 6 }}>
              <button type="button" className="icon-btn icon-btn--plain" aria-label="返回" onClick={onBack}>
                <Icon name="chevron-left" size="22px" />
              </button>
              <h3 id="babyProfileTitle">{isNew ? '添加宝宝' : '宝宝档案'}</h3>
              {!isNew && baby?.ageText ? <span className="badge badge--y">{baby.ageText}</span> : <span className="od-spacer" style={{ width: 44, height: 44 }} aria-hidden="true" />}
            </div>
            <div className="form-scroll">
              {body}
              <div className="profile-mobile-foot">
                <button type="button" className="btn btn--ghost" onClick={onBack}>
                  返回
                </button>
                <button type="button" className="btn btn--primary" id="profileSaveMobile" disabled={saving} onClick={save}>
                  {saving ? (
                    <span className="spin" style={{ display: 'inline-flex' }}>
                      <Icon name="refresh" size="17px" />
                    </span>
                  ) : (
                    <Icon name="check" size="18px" />
                  )}
                  {saving ? '保存中…' : isNew ? '创建宝宝档案' : '保存修改'}
                </button>
              </div>
            </div>
          </div>
        </div>
        {lightbox}
        {cropDialog}
      </>
    );
  }

  return (
    <>
      {mode === 'desktop' ? (
        <div className="page-head">
          <div>
            <h2>{isNew ? '添加宝宝' : '宝宝档案'}</h2>
            <p>{isNew ? '填好基本信息后创建档案，系统会自动带上疫苗与里程碑模板' : '编辑头像、昵称、性别、出生日期、血型，管理出生证明等重要资料'}</p>
          </div>
          <div className="page-head__actions">
            <button type="button" className="btn btn--ghost" id="profileBackTop" onClick={onBack}>
              <Icon name="chevron-left" size="17px" />
              返回
            </button>
          </div>
        </div>
      ) : null}
      <div className="profile-grid">
        {basicCard}
        <div className="od-stack" style={{ '--od-gap': '18px' } as CSSProperties}>
          {docsCard}
          {dangerCard}
        </div>
      </div>
      {lightbox}
      {cropDialog}
    </>
  );
}
