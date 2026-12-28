'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Art, Icon, Mascot } from '../Icon';
import { UploadFileCard, type UploadView } from './FormLayer';
import { api, apiDelete, apiPost, downloadBlob, errMsg, fileNameFromDisposition } from '@/lib/client-api';
import { uploadCroppedPhotoPair } from '@/lib/upload-client';
import { isWeChatBrowser, releaseCardPng, renderCardPng, toneCssVars, triggerBlobDownload, type RenderedCardPng } from '@/lib/share-png';
import { useFitText } from '@/lib/useFitText';
import { usePhotoCrop } from '@/lib/usePhotoCrop';
import {
  EMPTY_AUDIT_FILTERS,
  MS_AGES,
  TODAY,
  addMonths,
  auditOptions,
  dateCN,
  filterAudit,
  formatSleepDetail,
  inferSleepKind,
  normalizeSleepRange,
  normalizeTitle,
  sleepEditPair,
  sleepNoteFromDetail,
  sortVaccines,
  typeMeta,
  vaccineMonthLabel,
  type AuditEntry,
  type AuditFilters,
  type MilestoneItem,
  type Rec,
  type RecType,
  type ToastKind,
  type VaccineItem,
} from '@/lib/data';
import type { ApiBackup, ApiBabyProfile } from '@/lib/api-types';
import type { MobileBaby } from './types';

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

/* ============================================================
   导入 / 导出（底部弹层）：真实导出 zip、真实导入 zip
   ============================================================ */

export function DataLayer({
  babies,
  activeBabyId,
  backups,
  onClose,
  onDataChanged,
  toast,
}: {
  babies: ApiBabyProfile[];
  activeBabyId?: string;
  backups: ApiBackup[];
  onClose: () => void;
  onDataChanged: () => Promise<void> | void;
  toast: (msg: string, kind?: ToastKind) => void;
}) {
  const [step, setStep] = useState<'idle' | 'running' | 'done'>('idle');
  const [strategy, setStrategy] = useState<'skip' | 'overwrite'>('skip');
  const [exportScope, setExportScope] = useState<string>('all');
  const [exporting, setExporting] = useState(false);
  const [exportProg, setExportProg] = useState<number | null>(null);
  const [exportDone, setExportDone] = useState<{ file: string; size: string } | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [impProg, setImpProg] = useState(12);
  const [impStatus, setImpStatus] = useState('正在上传数据包…');
  const [result, setResult] = useState<{ kind?: 'export' | 'backup'; restored?: boolean; added: number; skipped: number; overwritten: number; preBackup: string; scopeName: string } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [confirmAct, setConfirmAct] = useState<{ name: string; kind: 'restore' | 'delete' } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const effScope = exportScope === 'all' || !babies.some((b) => b.id === exportScope) ? 'all' : exportScope;
  const scopeName = effScope === 'all' ? '全部宝宝（' + babies.length + ' 位）' : (babies.find((b) => b.id === effScope)?.name || '');

  const runBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const r = await apiPost<{ backup: { name: string } }>('/api/backups', { note: '手动备份' });
      toast('备份成功：' + r.backup.name + '（保留最近 3 份）', 'ok');
      await onDataChanged();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBackupBusy(false);
    }
  };

  const doRestore = async (name: string) => {
    setConfirmAct(null);
    setRowBusy(name);
    try {
      await apiPost('/api/restore', { name });
      toast('已从 ' + name + ' 恢复，恢复前已自动备份当前数据', 'ok');
      await onDataChanged();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setRowBusy(null);
    }
  };

  const doDelete = async (name: string) => {
    setConfirmAct(null);
    setRowBusy(name);
    try {
      await apiDelete('/api/backups/' + encodeURIComponent(name));
      toast('已删除备份 ' + name, 'info');
      await onDataChanged();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setRowBusy(null);
    }
  };

  const runExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExportErr(null);
    setExportDone(null);
    setExportProg(8);
    let p = 8;
    const timer = window.setInterval(() => {
      p = Math.min(86, p + 7 + Math.random() * 6);
      setExportProg(p);
    }, 140);
    try {
      const res = await fetch('/api/export?scope=' + encodeURIComponent(effScope));
      if (!res.ok) {
        let msg = '导出失败（HTTP ' + res.status + '）';
        try {
          const j = await res.json();
          if (j && j.error) msg = j.error;
        } catch {
          /* ignore */
        }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const fileName = fileNameFromDisposition(res.headers.get('Content-Disposition'), '宝宝成长记-导出.zip');
      window.clearInterval(timer);
      setExportProg(100);
      downloadBlob(blob, fileName);
      setExportDone({ file: fileName, size: formatSize(blob.size) });
      toast('zip 已导出并开始下载', 'ok');
      await onDataChanged();
    } catch (e) {
      window.clearInterval(timer);
      setExportProg(null);
      setExportErr(errMsg(e));
      toast(errMsg(e), 'err');
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (step !== 'running') return;
    let p = 12;
    setImpProg(12);
    const timer = window.setInterval(() => {
      p = Math.min(90, p + 8);
      setImpProg(p);
      setImpStatus(p < 40 ? '第 1 步：导入前自动备份当前数据…' : p < 70 ? '第 2 步：识别格式并写入数据（导出包按 id 合并 / 备份包整库恢复）…' : '第 3 步：写入图片并校验…');
    }, 260);
    (async () => {
      try {
        if (!importFile) throw new Error('请先选择要导入的 zip 文件');
        const form = new FormData();
        form.append('file', importFile, importFile.name);
        form.append('strategy', strategy);
        const r = await api<{ kind?: 'export' | 'backup'; restored?: boolean; added: number; skipped: number; overwritten: number; preBackup: string; scopeName: string }>('/api/import', { method: 'POST', body: form });
        window.clearInterval(timer);
        setImpProg(100);
        setResult(r);
        setStep('done');
        await onDataChanged();
      } catch (e) {
        window.clearInterval(timer);
        toast(errMsg(e), 'err');
        setStep('idle');
        setImportFile(null);
        if (fileRef.current) fileRef.current.value = '';
      }
    })();
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  let body: ReactNode;
  if (step === 'idle') {
    body = (
      <>
        <div className="card card--flat" style={{ display: 'grid', gap: 10 }} id="mobileBackupCard">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <b className="card-title">全量备份</b>
            <span className={'badge ' + (backups.length ? 'badge--m' : 'badge--y')}>{backups.length ? '正常' : '未备份'}</span>
          </div>
          <p className="card-sub">
            每日 03:00 自动整库备份（SQLite 数据库 + 全部图片），保留最近 3 份，文件名带备份时间。可下载、恢复或删除；备份 zip 也可以在下方「导入」里整库恢复。
          </p>
          <button type="button" className="btn btn--primary btn--block" id="mobileBackupNow" disabled={backupBusy || !!rowBusy} onClick={runBackup}>
            {backupBusy ? (
              <span className="spin" style={{ display: 'inline-flex' }}>
                <Icon name="refresh" size="18px" />
              </span>
            ) : (
              <Icon name="cloud" size="18px" />
            )}
            {backupBusy ? '正在备份…' : '立即备份'}
          </button>
          {backups.length ? (
            backups.map((b, i) => (
              <div key={b.name} className="backup-item backup-item--full" data-backup={b.name} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="backup-item__ico">
                    <Icon name="cloud" size="18px" />
                  </span>
                  <span className="backup-item__text">
                    <span className="backup-item__name" style={{ overflowWrap: 'anywhere' }}>
                      {b.name} {i === 0 ? <span className="badge badge--m">最新</span> : null}
                    </span>
                    <span className="backup-item__meta">
                      备份时间 {b.createdAt} · {b.note} · {formatSize(b.size)}
                    </span>
                  </span>
                </div>
                {confirmAct && confirmAct.name === b.name ? (
                  <div className="inline-note" style={{ alignItems: 'center' }}>
                    <span>
                      <Icon name="alert" size="16px" />
                    </span>
                    <span className="od-fill">{confirmAct.kind === 'delete' ? '删除后无法下载或恢复，确定？' : '会用这份备份整库覆盖当前数据（恢复前先自动备份当前数据），确定？'}</span>
                    <button
                      type="button"
                      className={'btn btn--sm ' + (confirmAct.kind === 'delete' ? 'btn--danger' : 'btn--primary')}
                      disabled={rowBusy === b.name}
                      onClick={() => (confirmAct.kind === 'delete' ? doDelete(b.name) : doRestore(b.name))}
                    >
                      {rowBusy === b.name ? '处理中…' : '确认'}
                    </button>
                    <button type="button" className="btn btn--sm btn--ghost" disabled={rowBusy === b.name} onClick={() => setConfirmAct(null)}>
                      取消
                    </button>
                  </div>
                ) : (
                  <div className="od-cluster" style={{ '--od-gap': '6px', justifyContent: 'flex-end' } as CSSProperties}>
                    <a className="btn btn--sm" href={'/api/backups/' + encodeURIComponent(b.name)} download>
                      <Icon name="download" size="15px" />
                      下载
                    </a>
                    <button type="button" className="btn btn--sm" disabled={!!rowBusy || backupBusy} onClick={() => setConfirmAct({ name: b.name, kind: 'restore' })}>
                      <Icon name="refresh" size="15px" />
                      恢复
                    </button>
                    <button type="button" className="btn btn--sm btn--danger" disabled={!!rowBusy || backupBusy} onClick={() => setConfirmAct({ name: b.name, kind: 'delete' })}>
                      <Icon name="trash" size="15px" />
                      删除
                    </button>
                  </div>
                )}
              </div>
            ))
          ) : (
            <p className="card-sub" style={{ margin: 0 }}>
              还没有备份，点「立即备份」生成第一份。
            </p>
          )}
        </div>
        <div className="card card--flat" style={{ display: 'grid', gap: 10 }}>
          <b className="card-title">导出（数据迁移包）</b>
          <p className="card-sub">zip = manifest.json + data.json + media/（全部上传的图片）。用于迁移或合并到另一台设备，可以导出全部宝宝或只导出某一个宝宝。</p>
          <div className="field">
            <span className="field-label" id="exportScopeLabel">
              导出范围
            </span>
            <div className="chip-row" role="radiogroup" aria-labelledby="exportScopeLabel">
              <button type="button" className="chip chip--touch" role="radio" id="expScopeAll" aria-pressed={effScope === 'all'} onClick={() => setExportScope('all')}>
                全部宝宝（{babies.length} 位）
              </button>
              {babies.map((b) => (
                <button key={b.id} type="button" className="chip chip--touch" role="radio" aria-pressed={effScope === b.id} onClick={() => setExportScope(b.id)}>
                  仅 {b.name}
                  {b.id === activeBabyId ? '（当前）' : ''}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="btn btn--mint btn--block" id="exportBtn" disabled={exporting || !babies.length} onClick={runExport}>
            {exporting ? (
              <span className="spin" style={{ display: 'inline-flex' }}>
                <Icon name="refresh" size="18px" />
              </span>
            ) : (
              <Icon name="download" size="18px" />
            )}
            {exporting ? '正在打包…' : effScope === 'all' ? '导出全部宝宝（zip）' : '导出 ' + scopeName + '（zip）'}
          </button>
          <div className="card-sub" id="exportState" role="status" aria-live="polite">
            {exportProg !== null ? (
              <div className="progress" style={{ marginBottom: 6 }}>
                <div className="progress__bar" style={{ width: exportProg + '%' }} />
              </div>
            ) : null}
            {exportDone ? (
              <>
                <b style={{ color: 'var(--ok)' }}>
                  <Icon name="check" size="14px" /> 导出完成
                </b>
                ：{exportDone.file}（{exportDone.size}），已开始下载
              </>
            ) : exportErr ? (
              <b style={{ color: 'var(--danger)' }}>导出失败：{exportErr}</b>
            ) : exporting ? (
              '正在服务端打包数据库、媒体与 manifest…'
            ) : null}
          </div>
        </div>
        <div className="card card--flat" style={{ display: 'grid', gap: 10 }}>
          <b className="card-title">导入（导出包 / 备份包）</b>
          <p className="card-sub">
            两种 zip 都能导入：<b>导出迁移包</b>按 id 合并（本机没有的新增，已存在的按下面策略）；<b>全量备份包</b>整库覆盖恢复。导入前都会自动备份当前数据。
          </p>
          <div className="field">
            <span className="field-label" id="conflictLabel">
              冲突策略（仅对导出迁移包生效，备份包始终整库恢复）
            </span>
            <div className="chip-row" role="radiogroup" aria-labelledby="conflictLabel">
              <button type="button" className="chip chip--touch" role="radio" aria-pressed={strategy === 'skip'} onClick={() => setStrategy('skip')}>
                跳过已有（推荐）
              </button>
              <button type="button" className="chip chip--touch" role="radio" aria-pressed={strategy === 'overwrite'} onClick={() => setStrategy('overwrite')}>
                覆盖已有
              </button>
            </div>
          </div>
          <input
            ref={fileRef}
            type="file"
            id="mobileImportFile"
            accept=".zip,application/zip,application/x-zip-compressed"
            className="sr-only"
            aria-label="选择要导入的 zip 数据包"
            onChange={(e) => {
              const f = e.target.files && e.target.files[0];
              if (f) {
                if (!/\.zip$/i.test(f.name)) {
                  toast('请选择 .zip 格式的数据包', 'err');
                  e.target.value = '';
                  return;
                }
                setImportFile(f);
              }
            }}
          />
          <div className="backup-item">
            <span className="backup-item__ico tone-b">
              <Icon name="file" size="18px" />
            </span>
            <span className="backup-item__text">
              <span className="backup-item__name">{importFile ? importFile.name : '还没有选择数据包'}</span>
              <span className="backup-item__meta">{importFile ? formatSize(importFile.size) + ' · 自动识别：导出迁移包 / 全量备份包' : '请选择由“导出”生成的迁移包，或“全量备份”生成的备份包'}</span>
            </span>
            <button type="button" className="btn btn--sm" id="mobileImportPick" onClick={() => fileRef.current?.click()}>
              {importFile ? '重新选择' : '选择 zip'}
            </button>
          </div>
          <button
            type="button"
            className="btn btn--primary btn--block"
            id="importBtn"
            onClick={() => {
              if (!importFile) {
                toast('请先选择要导入的 zip 文件', 'err');
                fileRef.current?.click();
                return;
              }
              setStep('running');
            }}
          >
            <Icon name="upload" size="18px" />
            开始导入
          </button>
        </div>
      </>
    );
  } else if (step === 'running') {
    body = (
      <div className="card card--flat" style={{ display: 'grid', gap: 10 }}>
        <b className="card-title">正在导入</b>
        <div className="inline-note inline-note--blue">
          <span>
            <Icon name="cloud" size="16px" />
          </span>
          <span>导入前会先为当前数据做一次自动备份（占用 3 份保留名额）。请不要关闭页面或刷新。</span>
        </div>
        <div className="progress">
          <div className="progress__bar progress__bar--blue" id="impBar" style={{ width: impProg + '%' }} />
        </div>
        <div className="card-sub" id="impStatus" role="status" aria-live="polite">
          {impStatus}
        </div>
      </div>
    );
  } else {
    const overwrite = strategy === 'overwrite';
    const isBackup = result?.kind === 'backup' || !!result?.restored;
    body = (
      <div className="card card--tint-y" style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
        <span className="badge badge--m">
          <Icon name="check" size="13px" /> {isBackup ? '已从备份整库恢复' : '导入完成'}
        </span>
        <b className="card-title">{isBackup ? `来源：${result?.scopeName || '全量备份包'}` : result ? `新增 ${result.added} 条、覆盖 ${result.overwritten} 条、跳过 ${result.skipped} 条` : '导入完成'}</b>
        <p className="card-sub">
          {isBackup
            ? `恢复前自动备份：${result?.preBackup || '已生成'}（可在「全量备份」列表里切回）· 审计日志已记录本次恢复。`
            : `来源：${result?.scopeName || '数据包'} · 冲突策略：${overwrite ? '覆盖已有' : '跳过已有'} · 导入前自动备份：${result?.preBackup || '已生成'} · 审计日志来源标记为“导入”。`}
        </p>
        <button type="button" className="btn btn--primary btn--sm" id="dataDoneBtn" onClick={onClose}>
          知道了
        </button>
      </div>
    );
  }

  return (
    <div className="layer" id="dataLayer">
      <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="dataTitle">
        <div className="sheet-handle" />
        <div className="sheet-head">
          <h3 id="dataTitle">数据管理与备份</h3>
          <button type="button" className="icon-btn icon-btn--plain" aria-label="关闭" onClick={onClose}>
            <Icon name="close" size="22px" />
          </button>
        </div>
        <div className="sheet-body" id="dataBody" style={step === 'idle' ? { maxHeight: '64vh', overflowY: 'auto' } : undefined}>
          {body}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   管理固定里程碑项目（全屏弹层）：增 / 改 / 删，同名不可重复
   ============================================================ */

export function MsManageLayer({
  baby,
  onClose,
  onAdd,
  onEdit,
  onDelete,
  toast,
}: {
  baby: MobileBaby;
  onClose: () => void;
  onAdd: (title: string, age: string) => void | Promise<void>;
  onEdit: (id: string, title: string, age: string) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  toast: (msg: string, kind?: ToastKind) => void;
}) {
  const catalog = baby.catalog;
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAge, setNewAge] = useState('12 月');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAge, setEditAge] = useState('1 月');
  const [delId, setDelId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const newRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLInputElement>(null);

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

  const submitAdd = async () => {
    if (busy) return;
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
    setBusy(true);
    try {
      await onAdd(title, newAge);
      setAdding(false);
      setNewTitle('');
      setNewAge('12 月');
    } catch {
      /* 父级已提示错误 */
    } finally {
      setBusy(false);
    }
  };

  const submitEdit = async (id: string) => {
    if (busy) return;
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
    setBusy(true);
    try {
      await onEdit(id, title, editAge);
      setEditingId(null);
    } catch {
      /* 父级已提示错误 */
    } finally {
      setBusy(false);
    }
  };

  const doneN = catalog.filter((x) => x.recorded).length;

  return (
    <div className="layer layer--full" id="msManageLayer">
      <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="msManageTitle">
        <div className="sheet-head" style={{ paddingTop: 6 }}>
          <button type="button" className="icon-btn icon-btn--plain" aria-label="返回" onClick={onClose}>
            <Icon name="chevron-left" size="22px" />
          </button>
          <h3 id="msManageTitle">管理里程碑项目</h3>
          <span className="badge badge--y" id="msManageCount">
            {catalog.length} 项 · 已记录 {doneN}
          </span>
        </div>
        <div className="form-scroll">
          <div className="form-body" id="msManageBody">
            {adding ? (
              <div className="card manage-add">
                <div className="card-sub" style={{ fontWeight: 700 }}>
                  添加固定项目
                </div>
                <div className="manage-add__row">
                  <input
                    ref={newRef}
                    className="input"
                    id="msNewTitle"
                    type="text"
                    maxLength={30}
                    placeholder="例如：会自己刷牙"
                    aria-label="新项目名称"
                    style={{ flex: '1 1 0', minWidth: 0 }}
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
                </div>
                <div className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
                  <button type="button" className="btn btn--primary btn--sm" id="msNewSave" disabled={busy} onClick={submitAdd}>
                    <Icon name="check" size="15px" />
                    添加
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAdding(false)}>
                    取消
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn--blue"
                id="msNewOpen"
                style={{ marginBottom: 12 }}
                onClick={() => {
                  setNewTitle('');
                  setNewAge('12 月');
                  setAdding(true);
                  setEditingId(null);
                  setDelId(null);
                }}
              >
                <Icon name="plus" size="17px" />
                添加固定项目
              </button>
            )}
            <div className="card" style={{ padding: '2px 0' }}>
              {!catalog.length ? (
                <div className="empty" style={{ padding: 20 }}>
                  <span className="empty__title">还没有项目</span>
                </div>
              ) : (
                catalog.map((m) => {
                  if (editingId === m.id) {
                    return (
                      <div key={m.id} className="manage-row" data-mrow={m.id}>
                        <div className="manage-row__edit">
                          <div className="manage-add__row">
                            <input
                              ref={editRef}
                              className="input"
                              type="text"
                              maxLength={30}
                              data-edit-title={m.id}
                              aria-label="修改项目名称"
                              style={{ flex: '1 1 0', minWidth: 0 }}
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  submitEdit(m.id);
                                }
                              }}
                            />
                            <select className="select" data-edit-age={m.id} aria-label="修改对应月龄" value={editAge} onChange={(e) => setEditAge(e.target.value)}>
                              {MS_AGES.map((a) => (
                                <option key={a} value={a}>
                                  {a}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
                            <button type="button" className="btn btn--primary btn--sm" data-ms-save={m.id} disabled={busy} onClick={() => submitEdit(m.id)}>
                              保存
                            </button>
                            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditingId(null)}>
                              取消
                            </button>
                            {m.recorded ? <span className="card-sub">已记录，改名会同步更新已有记录标题</span> : null}
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={m.id} className="manage-row" data-mrow={m.id}>
                      <div className="manage-row__main">
                        <span className="badge badge--y" style={{ flex: 'none' }}>
                          {m.age}
                        </span>
                        <span className="manage-row__title">{m.title}</span>
                        {m.recorded ? (
                          <span className="badge badge--m" style={{ flex: 'none' }}>
                            <Icon name="check" size="12px" />
                            已记录
                          </span>
                        ) : (
                          <span className="badge badge--muted" style={{ flex: 'none' }}>
                            未记录
                          </span>
                        )}
                        {delId === m.id ? (
                          <>
                            <button type="button" className="btn btn--danger btn--sm" data-ms-del-ok={m.id} disabled={busy} onClick={() => onDelete(m.id)}>
                              {m.recorded ? '确认删除（含记录）' : '确认删除'}
                            </button>
                            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDelId(null)}>
                              取消
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="icon-btn icon-btn--plain"
                              data-ms-edit={m.id}
                              aria-label={'编辑「' + m.title + '」'}
                              style={{ width: 38, height: 38 }}
                              onClick={() => {
                                setEditingId(m.id);
                                setEditTitle(m.title);
                                setEditAge(m.age);
                                setAdding(false);
                                setDelId(null);
                              }}
                            >
                              <Icon name="pencil" size="17px" />
                            </button>
                            <button
                              type="button"
                              className="icon-btn icon-btn--plain"
                              data-ms-del={m.id}
                              aria-label={'删除「' + m.title + '」'}
                              style={{ width: 38, height: 38, color: 'var(--coral-ink)' }}
                              onClick={() => {
                                setDelId(m.id);
                                setEditingId(null);
                              }}
                            >
                              <Icon name="trash" size="17px" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <p className="hint" style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 10 }}>
              默认项目来自《0-6 岁儿童发育行为评估表》社交行为列；同一宝宝下名称不能重复，删除已记录项目会同时移除它的里程碑记录与照片文件。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   分享卡片（全屏弹层）：3:4 竖版 / 1:1 方版；保存为真实 PNG
   里程碑详情与记录详情共用
   ============================================================ */

export interface ShareCardData {
  id: string;
  title: string;
  note: string;
  date: string;
  photo: string | null;
  art: string | null;
  /** 记录类型：决定右上角角标图标与配色（喂养 = 水滴等） */
  type: RecType;
}

export function ShareLayer({
  card,
  babyName,
  onClose,
  toast,
}: {
  card: ShareCardData;
  babyName: string;
  onClose: () => void;
  toast: (msg: string, kind?: ToastKind) => void;
}) {
  const [saving, setSaving] = useState(false);
  /* 微信内置浏览器不支持文件下载：改为弹出生成好的 PNG，让用户长按保存到相册 */
  const [manual, setManual] = useState<RenderedCardPng | null>(null);
  const manualRef = useRef<RenderedCardPng | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  /* 标题单行显示：放不下时自动缩小字号（最大 21px，最小 10px） */
  const [titleRef, titleSize] = useFitText<HTMLSpanElement>(card.title || '', 21, 10, [card.title, babyName]);

  useEffect(() => {
    return () => releaseCardPng(manualRef.current, 0);
  }, []);

  const hasMedia = !!(card.photo || card.art);
  const showPhoto = hasMedia;
  const meta = typeMeta(card.type);
  const tone = toneCssVars(meta.tone);

  const closeManual = () => {
    releaseCardPng(manualRef.current, 0);
    manualRef.current = null;
    setManual(null);
  };

  const save = async () => {
    if (!cardRef.current || saving) return;
    setSaving(true);
    try {
      const plainTitle = (card.title || '分享卡片').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 24);
      const fileName = `分享卡片-${plainTitle}.png`;
      const res = await renderCardPng({ babyName, title: card.title, note: card.note, date: card.date, photo: card.photo, art: card.art, type: card.type }, fileName);
      if (isWeChatBrowser()) {
        releaseCardPng(manualRef.current, 0);
        manualRef.current = res;
        setManual(res);
        toast('微信内不支持直接下载：长按图片即可保存到相册', 'info');
        return;
      }
      triggerBlobDownload(res.url, res.fileName);
      releaseCardPng(res, 60000);
      toast('已开始下载 ' + res.fileName + '，请在浏览器的「下载」里查看', 'ok');
    } catch (e) {
      toast('生成图片失败：' + errMsg(e), 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="layer layer--full" id="shareLayer">
      <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="shareTitle">
        <div className="sheet-head" style={{ paddingTop: 6 }}>
          <button type="button" className="icon-btn icon-btn--plain" aria-label="返回" onClick={onClose}>
            <Icon name="chevron-left" size="22px" />
          </button>
          <h3 id="shareTitle">分享卡片</h3>
          <span className="od-spacer" style={{ width: 44, height: 44 }} aria-hidden="true" />
        </div>
        <div className="form-scroll">
          <div className="form-body">
            <div
              className="share-stage"
              id="shareStage"
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('.share-card__blank')) toast('已打开摄像头（原型演示）', 'info');
              }}
            >
              <div className="share-card" data-ratio="3:4" ref={cardRef}>
                <span className="share-card__tape" aria-hidden="true" />
                <span className="share-card__sticker" aria-hidden="true" style={{ background: `var(${tone.bg})`, color: `var(${tone.ink})` }}>
                  <Icon name={meta.icon} size="18px" />
                </span>
                <div className="share-card__media">
                  <div className="share-card__photo">
                    {showPhoto ? (
                      card.photo ? (
                        <img className="photo-thumb" src={card.photo} alt="分享卡片照片" />
                      ) : (
                        <Art kind={card.art as string} />
                      )
                    ) : (
                      <div className="share-card__blank">
                        <Mascot kind="rabbit" size={64} />
                        <b>去拍一张</b>
                        <span>还没有照片，留白等你来补</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="share-card__text">
                  <span className="share-card__kicker">
                    <Icon name="baby" size="13px" />
                    宝宝成长记 · {babyName}
                  </span>
                  <span className="share-card__title" ref={titleRef} style={{ fontSize: titleSize + 'px' }}>
                    {card.title}
                  </span>
                  {card.note ? <span className="share-card__note">{card.note}</span> : null}
                  <span className="share-card__date">
                    <Icon name="clock" size="12px" />
                    {card.date}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="form-foot" id="shareFoot">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            关闭
          </button>
          <button type="button" className="btn btn--primary" id="shareSave" disabled={saving} onClick={save}>
            {saving ? (
              <span className="spin" style={{ display: 'inline-flex' }}>
                <Icon name="refresh" size="18px" />
              </span>
            ) : (
              <Icon name="download" size="18px" />
            )}
            {saving ? '正在生成…' : '保存图片卡片'}
          </button>
        </div>
      </div>
      {manual ? (
        <div className="share-manual" id="shareManual" role="dialog" aria-modal="true" aria-label="保存图片">
          <div className="share-manual__card">
            <div className="share-manual__head">
              <b>长按图片保存到相册</b>
              <button type="button" className="icon-btn icon-btn--plain" aria-label="关闭" onClick={closeManual}>
                <Icon name="close" size="20px" />
              </button>
            </div>
            <p className="card-sub" style={{ textAlign: 'left', margin: 0 }}>
              当前是微信内置浏览器，不能直接下载文件：<b>长按下面这张图片</b>，选择「保存图片」即可。想直接下载文件，可点右上角「···」选择在浏览器打开后再保存。
            </p>
            <img className="share-manual__img" src={manual.dataUrl} alt="分享卡片 PNG，长按保存" draggable={false} />
            <div className="share-manual__foot">
              <a className="link-btn" href={manual.url} download={manual.fileName} target="_blank" rel="noopener noreferrer">
                仍要尝试下载 {manual.fileName}
              </a>
              <button type="button" className="btn btn--primary btn--sm" onClick={closeManual}>
                完成
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================
   记录详情（全屏弹层）：查看完整内容与照片；编辑日期 / 时间 / 标题 / 类型对应数据 / 备注 / 照片；右上角分享
   ============================================================ */

export interface RecordEditPatch {
  date: string;
  time: string;
  title: string;
  detail: string;
  art: string | null;
  photoMediaId: string | null;
  photoOriginalMediaId?: string | null;
  height?: number | null;
  weight?: number | null;
  sleep?: { start: string; end: string; kind: string; wakes: number } | null;
}

/** 从记录里解析睡眠字段（优先结构化字段，老数据退回解析备注里的时间段），开始 / 结束补全为带日期的 datetime-local 值 */
function parseSleepForEdit(rec: Rec): { start: string; end: string; kind: string; wake: number; note: string } {
  const src = rec.detail || '';
  const meta = rec.sleep;
  const fallback = rec.date || TODAY;
  let sRaw = '';
  let eRaw = '';
  let kindRaw = '';
  let wake = 0;
  if (meta && meta.start && meta.end) {
    sRaw = meta.start;
    eRaw = meta.end;
    kindRaw = String(meta.kind || '');
    wake = Math.max(0, Number(meta.wakes) || 0);
  } else {
    const m = src.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/);
    const km = src.match(/·\s*(小睡|夜睡)/);
    const wm = src.match(/起夜\s*(\d+)\s*次/);
    const pad = (h: string) => (h.length < 2 ? '0' + h : h);
    sRaw = m ? pad(m[1]) + ':' + m[2] : rec.time || '';
    eRaw = m ? pad(m[3]) + ':' + m[4] : '';
    kindRaw = km && (km[1] === '小睡' || km[1] === '夜睡') ? km[1] : '';
    wake = wm ? parseInt(wm[1], 10) || 0 : 0;
  }
  const pair = sleepEditPair(fallback, sRaw, eRaw);
  const kind = kindRaw === '夜睡' || kindRaw === '小睡' ? kindRaw : pair.range ? inferSleepKind(pair.range.startMin, pair.range.endMin, pair.range.cross) : '小睡';
  return { start: pair.start, end: pair.end, kind, wake, note: sleepNoteFromDetail(src) };
}

export function RecordDetailLayer({
  rec,
  babyName,
  onClose,
  onDelete,
  onSaved,
  onShare,
  toast,
}: {
  rec: Rec;
  babyName: string;
  onClose: () => void;
  onDelete: () => void;
  onSaved: (patch: RecordEditPatch) => Promise<void>;
  onShare: () => void;
  toast: (msg: string, kind?: ToastKind) => void;
}) {
  const m = typeMeta(rec.type);
  const date = rec.date || TODAY;
  const hasMedia = !!(rec.photo || rec.photoOriginal || rec.media);

  const [editing, setEditing] = useState(false);
  const [editDate, setEditDate] = useState(rec.date || TODAY);
  const [editTime, setEditTime] = useState(rec.time || '');
  const [editTitle, setEditTitle] = useState(rec.title || '');
  const [editDetail, setEditDetail] = useState(rec.detail || '');
  const [editHeight, setEditHeight] = useState(rec.height != null ? String(rec.height) : '');
  const [editWeight, setEditWeight] = useState(rec.weight != null ? String(rec.weight) : '');
  const [sleepStart, setSleepStart] = useState('');
  const [sleepEnd, setSleepEnd] = useState('');
  const [sleepKind, setSleepKind] = useState('');
  const [sleepWake, setSleepWake] = useState(0);
  const [photoUrl, setPhotoUrl] = useState<string | null>(rec.photo || null);
  const [photoId, setPhotoId] = useState<string | null>(rec.photoId || null);
  const [photoOriginalUrl, setPhotoOriginalUrl] = useState<string | null>(rec.photoOriginal || null);
  const [photoOriginalId, setPhotoOriginalId] = useState<string | null>(rec.photoOriginalId || null);
  const [art, setArt] = useState<string | null>(rec.photoId ? null : rec.media || null);
  const [upload, setUpload] = useState<UploadView | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const startEdit = () => {
    const sp = parseSleepForEdit(rec);
    setEditDate(rec.date || TODAY);
    setEditTime(rec.time || '');
    setEditTitle(rec.title || '');
    setEditDetail(rec.type === 'sleep' ? sp.note : rec.detail || '');
    setEditHeight(rec.height != null ? String(rec.height) : '');
    setEditWeight(rec.weight != null ? String(rec.weight) : '');
    setSleepStart(sp.start);
    setSleepEnd(sp.end);
    setSleepKind(sp.kind);
    setSleepWake(sp.wake);
    setPhotoUrl(rec.photo || null);
    setPhotoId(rec.photoId || null);
    setPhotoOriginalUrl(rec.photoOriginal || null);
    setPhotoOriginalId(rec.photoOriginalId || null);
    setArt(rec.photoId || rec.photoOriginal ? null : rec.media || null);
    setUpload(null);
    setEditing(true);
  };

  const pickPhoto = async (cropped: File | undefined | null, original?: File | null) => {
    if (!cropped) return;
    const src = original || cropped;
    if (!/^image\//.test(src.type || '')) {
      toast('只支持 JPG / PNG / WebP 等图片文件', 'err');
      return;
    }
    setUpload({ name: src.name || '照片.jpg', stage: 'compress', pct: 0, srcMB: src.size / 1048576, outMB: 0 });
    try {
      const res = await uploadCroppedPhotoPair(src, cropped, (st) => {
        if (alive.current) setUpload({ name: st.name, stage: st.stage === 'compress' ? 'compress' : st.stage === 'upload' ? 'upload' : 'done', pct: st.pct, srcMB: st.srcMB, outMB: st.outMB });
      });
      if (!alive.current) return;
      setPhotoUrl(res.photo.url);
      setPhotoId(res.photo.id);
      setPhotoOriginalUrl(res.original.url);
      setPhotoOriginalId(res.original.id);
      setArt(null);
      toast('照片已上传，点“保存修改”后生效', 'info');
    } catch (e) {
      if (alive.current) setUpload(null);
      toast(errMsg(e), 'err');
    }
  };

  /* 编辑换照片：先 1:1 裁剪，再走原有压缩上传 */
  const editPhotoCrop = usePhotoCrop({ toast, onCropped: (cropped, original) => pickPhoto(cropped, original) });

  const saveEdit = async () => {
    if (saving) return;
    if (upload && upload.stage !== 'done') {
      toast('照片还在上传中，请稍候', 'info');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate)) {
      toast('请选择记录日期', 'err');
      return;
    }
    const patch: RecordEditPatch = {
      date: editDate,
      time: rec.type === 'milestone' ? '' : editTime,
      title: editTitle.trim(),
      detail: editDetail.trim(),
      art: photoId ? null : art,
      photoMediaId: photoId || null,
      photoOriginalMediaId: photoId ? photoOriginalId || null : null,
    };
    if (rec.type === 'growth') {
      const h = editHeight.trim() === '' ? null : Number(editHeight);
      const w = editWeight.trim() === '' ? null : Number(editWeight);
      if (h != null && !(h > 0)) {
        toast('身高需要是大于 0 的数字', 'err');
        return;
      }
      if (w != null && !(w > 0)) {
        toast('体重需要是大于 0 的数字', 'err');
        return;
      }
      if (h == null && w == null) {
        toast('身高和体重至少填写一项', 'err');
        return;
      }
      if (!/^\d{2}:\d{2}$/.test(editTime)) {
        toast('请选择记录时间', 'err');
        return;
      }
      patch.height = h;
      patch.weight = w;
      patch.title = [h != null ? `身高 ${h} cm` : '', w != null ? `体重 ${w} kg` : ''].filter(Boolean).join(' · ');
    } else if (rec.type === 'sleep') {
      if (!sleepStart || !sleepEnd) {
        toast('请选择开始时间和结束时间', 'err');
        return;
      }
      const range = normalizeSleepRange(editDate || TODAY, sleepStart, sleepEnd);
      if (!range) {
        toast('结束时间需要晚于开始时间', 'err');
        return;
      }
      const hh = Math.floor(range.durationMin / 60);
      const mm = range.durationMin % 60;
      const kind = sleepKind === '夜睡' ? '夜睡' : '小睡';
      patch.date = range.startDate;
      patch.time = range.startTime;
      patch.title = `睡眠 ${hh} 小时 ${mm} 分钟`;
      patch.detail = editDetail.trim();
      patch.sleep = { start: range.startDT, end: range.endDT, kind, wakes: sleepWake };
    } else {
      if (rec.type !== 'milestone' && !/^\d{2}:\d{2}$/.test(editTime)) {
        toast('请选择记录时间', 'err');
        return;
      }
      if (!patch.title) {
        toast('记录标题不能为空', 'err');
        return;
      }
    }
    setSaving(true);
    try {
      await onSaved(patch);
      if (alive.current) {
        setEditing(false);
        setUpload(null);
        toast('修改已保存', 'ok');
      }
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  const srcText = rec.source === 'ai' ? 'AI 帮记' : rec.source === 'import' ? '导入' : rec.source === 'manual' ? '手动' : rec.source;
  const srcCls = rec.source === 'ai' ? 'badge--c' : rec.source === 'import' ? 'badge--b' : 'badge--muted';
  const toneCls = m.tone === 'b' ? 'badge--b' : m.tone === 'y' ? 'badge--y' : m.tone === 'c' ? 'badge--c' : 'badge--m';

  const hasEditPhoto = !!(photoUrl || art) || (upload && upload.stage !== 'done');

  return (
    <div className="layer layer--full" id="recordLayer">
      <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="recordDetailTitleM">
        <div className="sheet-head" style={{ paddingTop: 6 }}>
          <button type="button" className="icon-btn icon-btn--plain" aria-label={editing ? '取消编辑' : '返回'} onClick={editing ? () => setEditing(false) : onClose}>
            <Icon name="chevron-left" size="22px" />
          </button>
          <h3 id="recordDetailTitleM">{editing ? '编辑记录' : '记录详情'}</h3>
          {editing ? (
            <span className={'badge ' + toneCls}>{m.label}</span>
          ) : (
            <button type="button" className="detail-share-btn" id="recordShareBtn" aria-label="生成分享图片" onClick={onShare}>
              <Icon name="share" size="15px" />
              分享
            </button>
          )}
        </div>

        {editing ? (
          <>
            <div className="form-scroll">
              <div className="form-body" id="recordEditBody">
                {rec.type !== 'sleep' ? (
                  <div className={rec.type === 'milestone' ? 'form-row' : 'form-row form-row--2'}>
                    <div className="field">
                      <label htmlFor="editDate">日期</label>
                      <input className="input" type="date" id="editDate" max={TODAY} value={editDate} onChange={(e) => setEditDate(e.target.value)} />
                    </div>
                    {rec.type !== 'milestone' ? (
                      <div className="field">
                        <label htmlFor="editTime">时间</label>
                        <input className="input" type="time" id="editTime" value={editTime} onChange={(e) => setEditTime(e.target.value)} />
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {rec.type === 'sleep' ? (
                  <>
                    <div className="field">
                      <label htmlFor="editSleepStart">开始时间 *</label>
                      <input className="input" type="datetime-local" id="editSleepStart" value={sleepStart} onChange={(e) => setSleepStart(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="editSleepEnd">结束时间 *</label>
                      <input className="input" type="datetime-local" id="editSleepEnd" value={sleepEnd} onChange={(e) => setSleepEnd(e.target.value)} />
                    </div>
                    <div className="field">
                      <span className="field-label">睡眠类型</span>
                      <div className="chip-row" role="group" aria-label="睡眠类型">
                        {(['小睡', '夜睡'] as const).map((k) => (
                          <button key={k} type="button" className="chip" aria-pressed={sleepKind === k} onClick={() => setSleepKind(k)}>
                            {k}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="field">
                      <span className="field-label">起夜次数</span>
                      <div className="stepper" role="group" aria-label="起夜次数">
                        <button type="button" className="stepper__btn" aria-label="减少起夜次数" onClick={() => setSleepWake((w) => Math.max(0, w - 1))}>
                          −
                        </button>
                        <span className="stepper__val" id="editSleepWake">
                          {sleepWake}
                        </span>
                        <button type="button" className="stepper__btn" aria-label="增加起夜次数" onClick={() => setSleepWake((w) => Math.min(12, w + 1))}>
                          +
                        </button>
                      </div>
                    </div>
                  </>
                ) : null}
                {rec.type === 'growth' ? (
                  <div className="form-row form-row--2">
                    <div className="field">
                      <label htmlFor="editHeight">身高（cm）</label>
                      <input className="input" type="number" inputMode="decimal" step="0.1" min="0" id="editHeight" placeholder="例如 75" value={editHeight} onChange={(e) => setEditHeight(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="editWeight">体重（kg）</label>
                      <input className="input" type="number" inputMode="decimal" step="0.01" min="0" id="editWeight" placeholder="例如 10.4" value={editWeight} onChange={(e) => setEditWeight(e.target.value)} />
                    </div>
                  </div>
                ) : null}
                {rec.type === 'feed' || rec.type === 'diaper' || rec.type === 'note' || rec.type === 'milestone' ? (
                  <div className="field">
                    <label htmlFor="editTitle">标题 *</label>
                    <input className="input" id="editTitle" maxLength={80} value={editTitle} placeholder="记录标题" onChange={(e) => setEditTitle(e.target.value)} />
                  </div>
                ) : null}
                {rec.type === 'growth' || rec.type === 'sleep' ? (
                  <div className="inline-note inline-note--mint">
                    <span>
                      <Icon name="info" size="16px" />
                    </span>
                    <span>
                      {rec.type === 'growth'
                        ? '保存后标题会自动按身高体重重新生成（身高 x cm · 体重 y kg），统计曲线同步更新。'
                        : '保存后标题与「睡眠作息」统计会自动按起止日期时间、小睡 / 夜睡、起夜次数重新计算，跨夜睡眠按两天显示。'}
                    </span>
                  </div>
                ) : null}
                <div className="field">
                  <span className="field-label">照片</span>
                  <div className="media-pick">
                    <div className={hasEditPhoto ? 'art-thumb detail-original' : 'art-thumb detail-original rec-ph'} style={{ display: 'grid', placeItems: 'center' }}>
                      {photoOriginalUrl || photoUrl ? (
                        <img className="photo-thumb" src={(photoOriginalUrl || photoUrl) as string} alt="已选择的照片" />
                      ) : art ? (
                        <Art kind={art} />
                      ) : (
                        <span className="card-sub" style={{ padding: 22, textAlign: 'center' }}>
                          这条记录还没有照片
                          <br />
                          可以选一张照片，或使用示例照片
                        </span>
                      )}
                    </div>
                    {upload ? <UploadFileCard upload={upload} /> : null}
                    <input
                      ref={fileRef}
                      type="file"
                      id="editPhotoFile"
                      accept="image/*"
                      className="sr-only"
                      aria-label="选择新照片（可从相册选择或拍照）"
                      onChange={(e) => {
                        editPhotoCrop.open(e.target.files && e.target.files[0]);
                        e.target.value = '';
                      }}
                    />
                    <div className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
                      <button type="button" className="btn btn--blue btn--sm" id="editPhotoPick" disabled={!!upload && upload.stage !== 'done'} onClick={() => fileRef.current?.click()}>
                        <Icon name="camera" size="17px" />
                        {photoUrl || art ? '更换照片' : '选择照片'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => {
                          setUpload(null);
                          setPhotoUrl(null);
                          setPhotoId(null);
                          setPhotoOriginalUrl(null);
                          setPhotoOriginalId(null);
                          setArt('photo');
                        }}
                      >
                        用示例照片
                      </button>
                      {photoUrl || art ? (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          id="editPhotoClear"
                          onClick={() => {
                            setUpload(null);
                            setPhotoUrl(null);
                            setPhotoId(null);
                            setPhotoOriginalUrl(null);
                            setPhotoOriginalId(null);
                            setArt(null);
                            if (fileRef.current) fileRef.current.value = '';
                          }}
                        >
                          移除照片
                        </button>
                      ) : null}
                    </div>
                    <p className="hint" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                      上传前自动压缩到 ≤ 5 MB；保存后旧照片文件会从磁盘一并删除。
                    </p>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="editDetail">{rec.type === 'note' ? '内容 / 备注' : '备注（可选）'}</label>
                  <textarea
                    className="textarea"
                    id="editDetail"
                    rows={5}
                    placeholder={rec.type === 'note' ? '写下这条备注的内容…' : '备注（可选）…'}
                    value={editDetail}
                    onChange={(e) => setEditDetail(e.target.value)}
                  />
                  <span className="hint">
                    {rec.type === 'milestone'
                      ? '保存后会同步更新对应的里程碑项目（日期、时间、标题、备注、照片）。'
                      : '日期、时间、标题、对应数据、备注与照片都会写回这条记录；记录类型不可更改。'}
                  </span>
                </div>
              </div>
            </div>
            <div className="form-foot" id="recordEditFoot">
              <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)}>
                取消
              </button>
              <button type="button" className="btn btn--primary" id="recordEditSave" disabled={saving} onClick={saveEdit}>
                {saving ? (
                  <span className="spin" style={{ display: 'inline-flex' }}>
                    <Icon name="refresh" size="18px" />
                  </span>
                ) : (
                  <Icon name="check" size="18px" />
                )}
                {saving ? '保存中…' : '保存修改'}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="form-scroll">
              <div className="form-body" id="recordDetailBodyM">
                {hasMedia ? (
                  <div className="detail-original art-thumb">
                    {rec.photoOriginal || rec.photo ? (
                      <img className="photo-thumb" src={(rec.photoOriginal || rec.photo) as string} alt={rec.title + ' 的照片'} />
                    ) : (
                      <Art kind={rec.media as string} />
                    )}
                  </div>
                ) : (
                  <div className="card card--tape" style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: 22, textAlign: 'center' }}>
                    <span aria-hidden="true">
                      <Mascot kind="rabbit" size={84} />
                    </span>
                    <b className="hand" style={{ fontSize: 18 }}>
                      这条记录没有附带照片
                    </b>
                    <span className="card-sub">点下面的“编辑”可以补上照片。</span>
                  </div>
                )}
                <div>
                  <div className="od-cluster" style={{ '--od-gap': '6px', marginBottom: 6 } as CSSProperties}>
                    <span className={'tl-card__ico tone-' + m.tone} style={{ width: 30, height: 30 }}>
                      <Icon name={m.icon} size="17px" />
                    </span>
                    <span className={'badge ' + toneCls}>{m.label}</span>
                    <span className={'badge ' + srcCls}>{srcText}</span>
                    {hasMedia ? <span className="badge badge--m">含照片</span> : null}
                  </div>
                  <div className="detail-title">{rec.title}</div>
                  <span className="detail-date">
                    <Icon name="clock" size="15px" />
                    {dateCN(date)}{rec.type === 'milestone' || !rec.time ? '' : ' ' + rec.time} · {babyName}
                  </span>
                </div>
                <div className="card card--flat">
                  <p className="detail-note" style={{ whiteSpace: 'pre-wrap' }}>
                    {rec.detail || '这条记录没有填写备注。'}
                  </p>
                </div>
                <div className="inline-note">
                  <span>
                    <Icon name="info" size="16px" />
                  </span>
                  <span>可以点右上角的“分享”把这条记录生成图片卡片；点下面的“编辑”修改日期、时间、标题、数据、备注或照片。</span>
                </div>
              </div>
            </div>
            <div className="form-foot form-foot--split" id="recordFoot">
              <button
                type="button"
                className="btn btn--primary"
                id="recordEditBtn"
                onClick={() => {
                  if (rec.type === 'tooth') {
                    toast('出牙记录请在底部「+ → 出牙」里调整牙位与日期', 'info');
                    return;
                  }
                  startEdit();
                }}
              >
                <Icon name="pencil" size="17px" />
                编辑
              </button>
              <button type="button" className="btn btn--danger" id="recordDetailDel" onClick={onDelete}>
                <Icon name="trash" size="17px" />
                删除这条记录
              </button>
            </div>
          </>
        )}
      </div>
      {editPhotoCrop.dialog}
    </div>
  );
}

/* ============================================================
   疫苗接种清单（全屏弹层，手机端只读：点 ✓ 完成 / 取消完成）
   ============================================================ */

export function VaccineLayer({
  baby,
  onToggle,
  onClose,
}: {
  baby: MobileBaby;
  onToggle: (v: VaccineItem) => Promise<void>;
  onClose: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const { pending, done } = sortVaccines(baby.vaccines, baby.birthDate, baby.today);
  const todayMs = new Date(baby.today + 'T00:00:00').getTime();

  const toggle = async (v: VaccineItem) => {
    if (busyId) return;
    setBusyId(v.id);
    try {
      await onToggle(v);
    } finally {
      setBusyId(null);
    }
  };

  const row = (v: VaccineItem) => {
    const plan = baby.birthDate ? addMonths(baby.birthDate, v.month) : '';
    const overdueDays = !v.done && plan ? Math.floor((todayMs - new Date(plan + 'T00:00:00').getTime()) / 86400000) : 0;
    return (
      <div key={v.id} className={'card vaccine-row' + (v.done ? ' is-done' : '')} data-vaccine={v.id}>
        <button
          type="button"
          className="vaccine-check"
          aria-pressed={v.done}
          disabled={busyId === v.id}
          aria-label={v.done ? '取消完成 ' + v.name : '标记完成 ' + v.name}
          onClick={() => toggle(v)}
        >
          {v.done ? <Icon name="check" size="18px" /> : busyId === v.id ? <span className="spin">…</span> : null}
        </button>
        <div className="vaccine-row__main">
          <div className="vaccine-row__name">
            {v.name}
            {v.dose ? <span className="badge badge--muted">{v.dose}</span> : null}
            {overdueDays > 0 ? <span className="badge badge--c">已逾期 {overdueDays} 天</span> : null}
          </div>
          <div className="vaccine-row__sub">
            <span>{vaccineMonthLabel(v.month)}</span>
            {plan ? <span>· 计划 {plan}</span> : null}
            {v.note ? <span>· {v.note}</span> : null}
            {v.done && v.doneDate ? <span>· 完成于 {v.doneDate}</span> : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="layer layer--full" id="vaccineLayer">
      <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="vaccineTitle">
        <div className="sheet-head" style={{ paddingTop: 6 }}>
          <button type="button" className="icon-btn icon-btn--plain" aria-label="返回" onClick={onClose}>
            <Icon name="chevron-left" size="22px" />
          </button>
          <h3 id="vaccineTitle">疫苗接种</h3>
          <span className="badge badge--y" id="vacPendingBadge">
            {pending.length} 项待接种
          </span>
        </div>
        <div className="form-scroll">
          <div className="form-body" id="vaccineBody">
            <p className="card-sub">
              {baby.name} · 按接种月份排好的清单：越接近今天的越靠上；已完成按完成时间倒序排在下面。点 ○ 标记完成，点已完成的 ✓ 取消完成。
            </p>
            {!pending.length && !done.length ? (
              <div className="empty">
                <span aria-hidden="true">
                  <Mascot kind="rabbit" size={96} />
                </span>
                <span className="empty__title">还没有疫苗项目</span>
                <span style={{ fontSize: 13.5 }}>请到桌面端「疫苗接种」页添加。</span>
              </div>
            ) : (
              <>
                <div className="sec-head" style={{ marginTop: 2 }}>
                  <h3>待接种</h3>
                  <span className="badge badge--b">{pending.length}</span>
                </div>
                {pending.length ? <div className="vaccine-list">{pending.map(row)}</div> : <p className="card-sub">所有疫苗都已完成啦。</p>}
                {done.length ? (
                  <>
                    <div className="sec-head">
                      <h3>已完成</h3>
                      <span className="badge badge--m">{done.length}</span>
                    </div>
                    <div className="vaccine-list">{done.map(row)}</div>
                  </>
                ) : null}
              </>
            )}
            <p className="card-sub" style={{ textAlign: 'center' }}>
              增删改疫苗项目、修改完成日期请在桌面端「疫苗接种」页操作
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   审计日志（全屏弹层）：日期 / 设备 / 操作 / 对象 / 来源筛选，可单独或联合
   ============================================================ */

export function AuditLayer({ audit, onClose }: { audit: AuditEntry[]; onClose: () => void }) {
  const [filters, setFilters] = useState<AuditFilters>(EMPTY_AUDIT_FILTERS);
  const opts = auditOptions(audit);
  const list = filterAudit(audit, filters);
  const active = (Object.keys(EMPTY_AUDIT_FILTERS) as (keyof AuditFilters)[]).some((k) => filters[k] !== EMPTY_AUDIT_FILTERS[k]);
  const setF = (k: keyof AuditFilters, v: string) => setFilters((f) => ({ ...f, [k]: v }));

  const select = (id: string, label: string, key: keyof AuditFilters, allLabel: string, values: string[]) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select className="select" id={id} value={filters[key]} onChange={(e) => setF(key, e.target.value)}>
        <option value="all">{allLabel}</option>
        {values.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div
      className="layer layer--full"
      id="auditLayer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="auditTitle">
        <div className="sheet-head" style={{ paddingTop: 6 }}>
          <button type="button" className="icon-btn icon-btn--plain" aria-label="返回" onClick={onClose}>
            <Icon name="chevron-left" size="22px" />
          </button>
          <h3 id="auditTitle">审计日志</h3>
          <span className="badge badge--b">只记写操作</span>
        </div>
        <div className="form-scroll">
          <div className="form-body" id="auditBody">
            <p className="card-sub">只记录写操作（新增、编辑、删除、导入、导出、备份、恢复等），查看不记录。下面五个条件可以单独用，也可以多项同时选（取交集）。</p>
            <div className="card audit-filters audit-filters--mobile" role="search" aria-label="审计日志筛选">
              {select('mafDate', '日期', 'date', '全部日期', opts.dates)}
              {select('mafSource', '来源', 'source', '全部来源', opts.sources)}
              {select('mafDevice', '设备', 'device', '全部设备', opts.devices)}
              {select('mafOp', '操作', 'op', '全部操作', opts.ops)}
              {select('mafObject', '对象', 'object', '全部对象', opts.objects)}
            </div>
            <div className="audit-count-row">
              <span className="card-sub" id="auditCount">
                当前 {list.length} 条{active ? '（共 ' + audit.length + ' 条）' : ''}
              </span>
              {active ? (
                <button type="button" className="btn btn--sm" id="auditResetMobile" onClick={() => setFilters(EMPTY_AUDIT_FILTERS)}>
                  <Icon name="refresh" size="15px" />
                  重置筛选
                </button>
              ) : null}
            </div>
            {list.length ? (
              list.map((a, i) => {
                const srcCls = a.source === 'AI' ? 'badge--c' : a.source === '导入' ? 'badge--b' : 'badge--muted';
                return (
                  <article key={a.time + '-' + i} className="card audit-item">
                    <div className="audit-item__top">
                      <span className="audit-item__type">
                        {a.op} · {a.object}
                      </span>
                      <span className={'badge ' + srcCls}>{a.source}</span>
                      <span className="audit-item__time">{a.time}</span>
                    </div>
                    <div className="audit-item__obj">{a.summary}</div>
                    <div className="audit-item__meta">
                      <span>
                        {a.device}（{a.deviceId}）
                      </span>
                      <span>IP {a.ip}</span>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="empty">
                <span style={{ width: 130 }} aria-hidden="true">
                  <Art kind="note" />
                </span>
                <span className="empty__title">没有符合条件的操作日志</span>
                <span style={{ fontSize: '13.5px' }}>放宽或重置筛选条件再试试。</span>
                {active ? (
                  <button type="button" className="btn btn--sm" onClick={() => setFilters(EMPTY_AUDIT_FILTERS)}>
                    清空筛选条件
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

