'use client';

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, Mascot } from './Icon';
import { Lightbox } from './Lightbox';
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
 * 编辑头像、昵称、性别、出生日期、血型；管理出生证明等关键图片（点击放大、再点缩小）；底部可删除宝宝。
 */
export function BabyProfile({ mode, baby, today, onBack, onSaved, onDeleted, toast }: BabyProfileProps) {
  const isNew = !baby;
  const [name, setName] = useState(baby?.name || '');
  const [gender, setGender] = useState(baby?.gender || '');
  const [bloodType, setBloodType] = useState(baby?.bloodType || '');
  const [birthDate, setBirthDate] = useState(baby?.birthDate || '');
  const [avatarArt, setAvatarArt] = useState<'bear' | 'rabbit'>(baby?.avatarArt || 'bear');
  const [avatarMediaId, setAvatarMediaId] = useState<string | null>(baby?.avatarMediaId || null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(baby?.avatarUrl || null);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [docs, setDocs] = useState<ApiDoc[]>(baby?.docs || []);
  const [docTitle, setDocTitle] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [docDelId, setDocDelId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const birthRef = useRef<HTMLInputElement>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const docFileRef = useRef<HTMLInputElement>(null);

  const pickAvatar = async (file: File | null | undefined) => {
    if (!file) return;
    setAvatarBusy(true);
    try {
      const res = await processAndUploadPhoto(file);
      setAvatarMediaId(res.id);
      setAvatarUrl(res.url);
      toast('头像照片已上传，点“保存”后生效', 'info');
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

  const addDoc = async (file: File | null | undefined) => {
    if (!file || !baby) return;
    setDocBusy(true);
    try {
      const up = await processAndUploadPhoto(file);
      const r = await apiPost<{ doc: ApiDoc }>('/api/babies/' + baby.id + '/docs', { title: docTitle.trim(), mediaId: up.id });
      setDocs((list) => [...list, r.doc]);
      setDocTitle('');
      toast('已添加图片' + (docTitle.trim() ? '「' + docTitle.trim() + '」' : ''), 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setDocBusy(false);
    }
  };

  const renameDoc = async (doc: ApiDoc, title: string) => {
    const t = title.trim().slice(0, 30);
    if (t === doc.title) return;
    try {
      await apiPatch('/api/docs/' + doc.id, { title: t });
      setDocs((list) => list.map((d) => (d.id === doc.id ? { ...d, title: t } : d)));
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const deleteDoc = async (doc: ApiDoc) => {
    try {
      await apiDelete('/api/docs/' + doc.id);
      setDocs((list) => list.filter((d) => d.id !== doc.id));
      setDocDelId(null);
      toast('已删除图片，对应图片文件已一起删除', 'info');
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
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setAvatarMediaId(null);
                  setAvatarUrl(null);
                }}
              >
                移除照片
              </button>
            ) : null}
          </div>
          <div className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
            <span className="card-sub">或使用内置涂鸦头像：</span>
            <button type="button" className="chip" aria-pressed={!avatarUrl && avatarArt === 'bear'} onClick={() => { setAvatarArt('bear'); setAvatarMediaId(null); setAvatarUrl(null); }}>
              小熊
            </button>
            <button type="button" className="chip" aria-pressed={!avatarUrl && avatarArt === 'rabbit'} onClick={() => { setAvatarArt('rabbit'); setAvatarMediaId(null); setAvatarUrl(null); }}>
              小兔
            </button>
          </div>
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
        关键图片
        <span className="badge badge--muted">{docs.length} 张</span>
      </h3>
      <p className="card-sub">出生证明、疫苗本、医保卡等关键图片。点击图片放大，再点一下缩小。</p>
      {isNew ? (
        <div className="inline-note">
          <span>
            <Icon name="info" size="16px" />
          </span>
          <span>先点“创建宝宝档案”保存，之后就可以在这里添加出生证明等图片。</span>
        </div>
      ) : (
        <>
          <div className="profile-doc-add">
            <input
              className="input"
              type="text"
              maxLength={30}
              placeholder="图片标题，例如：出生证明"
              aria-label="新图片标题"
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
              {docBusy ? '上传中…' : '选择图片'}
            </button>
            <input
              ref={docFileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="选择关键图片"
              onChange={(e) => {
                addDoc(e.target.files && e.target.files[0]);
                e.target.value = '';
              }}
            />
          </div>
          {docs.length ? (
            <div className="doc-grid">
              {docs.map((doc) => (
                <div key={doc.id} className="doc-card">
                  <button type="button" className="doc-card__img" onClick={() => setZoom({ src: doc.url, alt: doc.title || '关键图片' })} aria-label={'放大查看 ' + (doc.title || '图片')}>
                    <img src={doc.url} alt={doc.title || '关键图片'} loading="lazy" />
                    <span className="doc-card__zoom">
                      <Icon name="eye" size="14px" />
                      点击放大
                    </span>
                  </button>
                  <input
                    className="doc-card__title"
                    type="text"
                    maxLength={30}
                    defaultValue={doc.title}
                    placeholder="未命名图片"
                    aria-label="图片标题"
                    onBlur={(e) => renameDoc(doc, e.target.value)}
                  />
                  {docDelId === doc.id ? (
                    <div className="doc-card__actions">
                      <button type="button" className="btn btn--danger btn--sm" onClick={() => deleteDoc(doc)}>
                        确认删除（含图片）
                      </button>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDocDelId(null)}>
                        取消
                      </button>
                    </div>
                  ) : (
                    <div className="doc-card__actions">
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDocDelId(doc.id)}>
                        <Icon name="trash" size="15px" />
                        删除
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty" style={{ padding: '18px 12px' }}>
              <span style={{ width: 110 }} aria-hidden="true">
                <Mascot kind="rabbit" size={84} />
              </span>
              <span className="empty__title">还没有关键图片</span>
              <span style={{ fontSize: 13 }}>填好标题，点“选择图片”上传出生证明等图片。</span>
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
          <p className="card-sub">删除后会同时移除该宝宝的全部记录、里程碑、出牙记录、疫苗、头像与关键图片文件，且无法恢复（只能从旧备份找回）。</p>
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
              确认删除「{baby.name}」？它的全部记录、里程碑、疫苗、{docs.length} 张关键图片和头像照片会一起从数据库与磁盘删除。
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
      </>
    );
  }

  return (
    <>
      {mode === 'desktop' ? (
        <div className="page-head">
          <div>
            <h2>{isNew ? '添加宝宝' : '宝宝档案'}</h2>
            <p>{isNew ? '填好基本信息后创建档案，系统会自动带上疫苗与里程碑模板' : '编辑头像、昵称、性别、出生日期、血型，管理出生证明等关键图片'}</p>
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
    </>
  );
}
