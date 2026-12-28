'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import './desktop.css';
import { Art, Icon, Mascot } from '@/components/Icon';
import { ThemeSeg } from '@/components/ThemeSeg';
import { ToastRegion, useToasts } from '@/components/Toasts';
import { Dialog } from '@/components/Dialog';
import dynamic from 'next/dynamic';
import type { DesktopBaby, RecDlgRequest, RecSaveData } from '@/components/desktop/RecordDialog';
import type { ShareCardInfo } from '@/components/desktop/ShareCardDialog';
import { DatePickButton } from '@/components/DatePickButton';
import { PillSelect } from '@/components/PillSelect';
import { WidgetTools } from '@/components/WidgetTools';
import { ToothPanel } from '@/components/ToothPanel';

/* 按需加载：弹窗、图表、档案页、分享窗口体积较大，只在真正打开对应界面时才下载对应 chunk，减小首屏 JS */
const DesktopLineChart = dynamic(() => import('@/components/Charts').then((m) => m.DesktopLineChart), { ssr: false });
const DesktopBarChart = dynamic(() => import('@/components/Charts').then((m) => m.DesktopBarChart), { ssr: false });
const SleepRhythmChart = dynamic(() => import('@/components/Charts').then((m) => m.SleepRhythmChart), { ssr: false });
const RecordDialog = dynamic(() => import('@/components/desktop/RecordDialog').then((m) => m.RecordDialog), { ssr: false });
const RecordDetailDialog = dynamic(() => import('@/components/desktop/RecordDetailDialog').then((m) => m.RecordDetailDialog), { ssr: false });
const MsDetailDialog = dynamic(() => import('@/components/desktop/MilestoneDialogs').then((m) => m.MsDetailDialog), { ssr: false });
const MsManageDialog = dynamic(() => import('@/components/desktop/MilestoneDialogs').then((m) => m.MsManageDialog), { ssr: false });
const MsPickDialog = dynamic(() => import('@/components/desktop/MilestoneDialogs').then((m) => m.MsPickDialog), { ssr: false });
const MsRecordDialog = dynamic(() => import('@/components/desktop/MilestoneDialogs').then((m) => m.MsRecordDialog), { ssr: false });
const ShareCardDialog = dynamic(() => import('@/components/desktop/ShareCardDialog').then((m) => m.ShareCardDialog), { ssr: false });
const AiKeyField = dynamic(() => import('@/components/AiKeyField').then((m) => m.AiKeyField), { ssr: false });
const BabyProfile = dynamic(() => import('@/components/BabyProfile').then((m) => m.BabyProfile), { ssr: false });
const VaccineBrief = dynamic(() => import('@/components/VaccineBrief').then((m) => m.VaccineBrief), { ssr: false });
import { useTheme } from '@/components/ThemeProvider';
import { api, apiDelete, apiGet, apiPatch, apiPost, downloadBlob, errMsg, fileNameFromDisposition } from '@/lib/client-api';
import { chartRange, computeBabyStats } from '@/lib/stats-client';
import { useIncrementalLimit } from '@/lib/useIncrementalLimit';
import { useWidgetOrder } from '@/lib/useWidgetOrder';
import { dateLabelYMD, groupByDate, selectTimeline } from '@/lib/timeline';
import type { ApiBabyDetail, ApiSettings, ApiState } from '@/lib/api-types';
import {
  EMPTY_AUDIT_FILTERS,
  TODAY,
  TYPE_KEYS,
  TYPES,
  addMonths,
  auditOptions,
  filterAudit,
  sortVaccines,
  weekdayCN,
  type AuditEntry,
  type AuditFilters,
  type MilestoneItem,
  type Rec,
  type RecType,
  type ToothRecord,
  type VaccineItem,
} from '@/lib/data';

type PageKey = 'overview' | 'timeline' | 'stats' | 'milestones' | 'vaccines' | 'data' | 'audit' | 'settings' | 'profile';
type Strategy = 'skip' | 'overwrite';

const PAGE_TITLES: Record<PageKey, string> = {
  overview: '宝宝概览',
  timeline: '时间线',
  stats: '统计图表',
  milestones: '里程碑',
  vaccines: '疫苗接种',
  data: '数据管理',
  audit: '审计日志',
  settings: '设置',
  profile: '宝宝档案',
};

const NAV_MAIN: { key: PageKey; icon: string; label: string }[] = [
  { key: 'overview', icon: 'baby', label: '宝宝概览' },
  { key: 'timeline', icon: 'today', label: '时间线' },
  { key: 'vaccines', icon: 'vaccine', label: '疫苗接种' },
  { key: 'stats', icon: 'stats', label: '统计图表' },
  { key: 'milestones', icon: 'milestone', label: '里程碑' },
];
const NAV_SYS: { key: PageKey; icon: string; label: string }[] = [
  { key: 'data', icon: 'file', label: '数据管理' },
  { key: 'audit', icon: 'history', label: '审计日志' },
  { key: 'settings', icon: 'settings', label: '设置' },
];

type StatWidgetId = 'vaccine' | 'height' | 'weight' | 'sleep' | 'feed' | 'diaper' | 'teeth' | 'milestone';
const STAT_WIDGETS: { id: StatWidgetId; name: string; span: 12 | 6 | 4 }[] = [
  { id: 'vaccine', name: '疫苗接种情况', span: 12 },
  { id: 'height', name: '身高曲线', span: 6 },
  { id: 'weight', name: '体重曲线', span: 6 },
  { id: 'sleep', name: '睡眠作息', span: 12 },
  { id: 'feed', name: '喂养次数', span: 4 },
  { id: 'diaper', name: '排便次数', span: 4 },
  { id: 'teeth', name: '牙齿成长', span: 4 },
  { id: 'milestone', name: '里程碑', span: 12 },
];
const STAT_WIDGET_DEFAULT = STAT_WIDGETS.map((w) => w.id);

type ConfirmState =
  | { kind: 'delete-record'; id: string }
  | { kind: 'clear-ms'; id: string }
  | { kind: 'delete-vaccine'; id: string }
  | { kind: 'restore'; name: string }
  | { kind: 'delete-backup'; name: string }
  | { kind: 'import' };

const EMPTY_BABY: DesktopBaby = {
  id: '',
  name: '',
  birth: '',
  age: '',
  meta: '',
  weight: null,
  height: null,
  teeth: 0,
  art: 'bear',
  teethRecords: [],
  catalog: [],
};

function formatSize(bytes: number): string {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

function plainName(n: string) {
  return n.replace(/[【】[\]]/g, '');
}

export default function DesktopPage() {
  const { pref, setPref } = useTheme();
  const { toasts, toast } = useToasts(2600);

  /* ---------- 服务器状态 ---------- */
  const [state, setState] = useState<ApiState | null>(null);
  const [bootErr, setBootErr] = useState('');
  const babyIdRef = useRef('');

  const refresh = useCallback(async (babyId?: string | null): Promise<ApiState | null> => {
    try {
      const target = babyId === undefined ? babyIdRef.current : babyId || '';
      const s = await apiGet<ApiState>('/api/state' + (target ? '?babyId=' + encodeURIComponent(target) : ''));
      babyIdRef.current = s.baby?.id || '';
      setState(s);
      setBootErr('');
      return s;
    } catch (e) {
      setBootErr(errMsg(e));
      return null;
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const babiesList = state?.babies || [];
  const babyDetail = state?.baby || null;
  const records = useMemo(() => state?.records || [], [state]);
  const backups = useMemo(() => state?.backups || [], [state]);
  const settings: ApiSettings | null = state?.settings || null;
  const today = state?.today || TODAY;

  const baby: DesktopBaby = useMemo(() => {
    if (!babyDetail) return EMPTY_BABY;
    let weight: number | null = null;
    let height: number | null = null;
    for (const r of records) {
      if (r.type !== 'growth') continue;
      if (r.weight != null) weight = r.weight;
      if (r.height != null) height = r.height;
    }
    const teeth = babyDetail.teethRecords.reduce((s, r) => s + r.idx.length, 0);
    return {
      id: babyDetail.id,
      name: babyDetail.name,
      birth: babyDetail.birthDate || '未填',
      age: babyDetail.ageText || '未填出生日期',
      meta: '共 ' + records.length + ' 条记录',
      weight,
      height,
      teeth,
      art: babyDetail.avatarArt,
      teethRecords: babyDetail.teethRecords as ToothRecord[],
      catalog: babyDetail.catalog as MilestoneItem[],
    };
  }, [babyDetail, records]);

  const catalog = baby.catalog;
  const hasBaby = !!babyDetail;

  /* ---------- 页面状态 ---------- */
  const [page, setPage] = useState<PageKey>('overview');
  const [profileTarget, setProfileTarget] = useState<string | null>(null);
  const lastPageRef = useRef<PageKey>('overview');

  /* 时间线：默认显示全部数据；query 支持时间 / 分类 / 模糊，selectedDate 为空表示全部日期，timelineFilter 为空表示全部分类 */
  const [timelineFilter, setTimelineFilter] = useState<'' | RecType>('');
  const [timelineQuery, setTimelineQuery] = useState('');
  const [timelineView, setTimelineView] = useState<'table' | 'cards'>('table');
  const [selectedDate, setSelectedDate] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const tlScrollRef = useRef<HTMLDivElement | null>(null);
  const tlList = useMemo(
    () => selectTimeline(records, { query: timelineQuery, date: selectedDate, type: timelineFilter }, sortOrder, today),
    [records, timelineQuery, selectedDate, timelineFilter, sortOrder, today],
  );
  const tlKey = (babyDetail?.id || '') + '|' + selectedDate + '|' + timelineFilter + '|' + sortOrder + '|' + timelineQuery.trim();
  const tlInc = useIncrementalLimit(tlKey, tlList.length, 40, tlScrollRef, page === 'timeline' && hasBaby);

  const [auditFilters, setAuditFilters] = useState<AuditFilters>(EMPTY_AUDIT_FILTERS);
  const [exportScope, setExportScope] = useState<string>('all');
  const [msFilter, setMsFilter] = useState<'all' | 'done' | 'todo'>('all');
  const [statsRefreshing, setStatsRefreshing] = useState(false);

  const [setDeviceInput, setSetDeviceInput] = useState('');
  const deviceInitRef = useRef(false);
  useEffect(() => {
    if (settings && !deviceInitRef.current) {
      deviceInitRef.current = true;
      setSetDeviceInput(settings.deviceName);
    }
  }, [settings]);

  const [importStrategy, setImportStrategy] = useState<Strategy>('skip');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [exportProg, setExportProg] = useState<number | null>(null);
  const [exportState, setExportState] = useState<ReactNode>(null);
  const [importProg, setImportProg] = useState<number | null>(null);
  const [importState, setImportState] = useState<ReactNode>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [backupRunning, setBackupRunning] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [recDlg, setRecDlg] = useState<RecDlgRequest | null>(null);
  const [msPickOpen, setMsPickOpen] = useState(false);
  const [msRec, setMsRec] = useState<{ key: number; itemId: string } | null>(null);
  const [msManageOpen, setMsManageOpen] = useState(false);
  const [msDetailId, setMsDetailId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [vacDlg, setVacDlg] = useState<{ key: number; item: VaccineItem | null } | null>(null);
  const [shareDlg, setShareDlg] = useState<{ kind: 'milestone' | 'record'; id: string } | null>(null);
  /* 审计日志按需加载：进入审计页时才请求 /api/audit */
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const statOrder = useWidgetOrder<StatWidgetId>(
    'bg_stats_order_desktop_v1',
    STAT_WIDGET_DEFAULT,
    settings?.statsOrder?.desktop,
    (order) => {
      apiPatch('/api/settings', { widgetOrder: { scope: 'desktop', order } }).catch(() => {
        /* 网络失败时至少保留本机 localStorage 顺序 */
      });
    },
    { teeth: 'milestone' },
  );

  const dialogSeq = useRef(0);
  const exportTimer = useRef<number | null>(null);
  const importTimer = useRef<number | null>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const deviceRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (exportTimer.current !== null) window.clearInterval(exportTimer.current);
      if (importTimer.current !== null) window.clearInterval(importTimer.current);
    };
  }, []);

  const typeMeta = (t: string) => TYPES[t as RecType] || TYPES.note;
  const typeLabel = (t: string) => typeMeta(t).label;

  /* ---------- 审计日志（按需） ---------- */
  const loadAudit = useCallback(async () => {
    try {
      const r = await apiGet<{ audit: AuditEntry[] }>('/api/audit');
      setAudit(Array.isArray(r.audit) ? r.audit : []);
    } catch {
      /* 忽略：下次进入审计页会重试 */
    }
  }, []);
  useEffect(() => {
    if (page === 'audit') void loadAudit();
  }, [page, loadAudit]);

  /* ---------- 导航 ---------- */
  const goPage = (p: PageKey) => {
    setPage(p);
    window.scrollTo(0, 0);
  };
  const openProfile = (id: string | null) => {
    if (page !== 'profile') lastPageRef.current = page;
    setProfileTarget(id ?? 'new');
    setPage('profile');
    window.scrollTo(0, 0);
  };
  const closeProfile = () => {
    setProfileTarget(null);
    setPage(lastPageRef.current === 'profile' ? 'overview' : lastPageRef.current);
    window.scrollTo(0, 0);
  };

  const switchBaby = async (id: string, silent = false) => {
    const s = await refresh(id);
    if (s && !silent) toast('已切换到 ' + (s.baby?.name || ''), 'info');
  };
  const cycleBaby = () => {
    if (!babiesList.length) return;
    const idx = babiesList.findIndex((b) => b.id === babyDetail?.id);
    const next = babiesList[(idx + 1) % babiesList.length];
    if (next && next.id !== babyDetail?.id) switchBaby(next.id);
  };

  /* ---------- 记录 ---------- */
  const openRecordDialog = (id?: string | null, presetType?: RecType) => {
    if (!hasBaby) {
      toast('请先添加宝宝档案', 'info');
      return;
    }
    if (!id && presetType === 'milestone') {
      openMsPickerDialog();
      return;
    }
    const rec = id ? records.find((r) => r.id === id) || null : null;
    if (rec && rec.type === 'milestone' && rec.itemId) {
      openMsDialog(rec.itemId);
      return;
    }
    const type: RecType = rec ? rec.type : presetType || 'note';
    setRecDlg({ key: ++dialogSeq.current, record: rec, type });
  };

  const openRecordDetail = (id: string) => {
    if (records.some((r) => r.id === id)) setDetailId(id);
  };

  /* 所有「分享」按钮统一跳到分享卡片窗口（关闭详情弹窗，避免两个原生 dialog 叠在一起） */
  const openShareForRecord = (rec: Rec) => {
    setDetailId(null);
    setShareDlg({ kind: 'record', id: rec.id });
  };
  const openShareForMilestone = (item: MilestoneItem) => {
    setMsDetailId(null);
    setShareDlg({ kind: 'milestone', id: item.id });
  };

  const saveRecordDialog = async (data: RecSaveData, editingId: string | null) => {
    const dlgKey = recDlg?.key;
    try {
      if (editingId) {
        await apiPatch('/api/records/' + editingId, {
          date: data.date,
          time: data.time,
          title: data.title,
          detail: data.detail,
          art: data.art,
          photoMediaId: data.photoMediaId,
          height: data.extra?.height,
          weight: data.extra?.weight,
          sleep: data.sleep,
        });
        toast('修改已保存', 'ok');
      } else {
        await apiPost('/api/records', {
          babyId: babyDetail!.id,
          date: data.date || tvDate(),
          type: data.type,
          time: data.time,
          title: data.title,
          detail: data.detail,
          art: data.art,
          photoMediaId: data.photoMediaId,
          extra: data.extra,
          sleep: data.sleep,
        });
        toast('新记录已保存', 'ok');
      }
      if (dlgKey !== undefined) setRecDlg((cur) => (cur && cur.key === dlgKey ? null : cur));
      await refresh();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };
  const tvDate = () => today;

  /* ---------- 出牙 ---------- */
  const addTeeth = async (idxs: number[]) => {
    try {
      await apiPost('/api/teeth', { babyId: babyDetail!.id, idx: idxs });
      await refresh();
    } catch (e) {
      toast(errMsg(e), 'err');
      throw e;
    }
  };
  const deleteTooth = async (id: string) => {
    try {
      await apiDelete('/api/teeth/' + id);
      await refresh();
      toast('已删除这条萌出记录', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };
  const changeToothDate = async (id: string, date: string) => {
    try {
      await apiPatch('/api/teeth/' + id, { date });
      await refresh();
      toast('日期已更新', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  /* ---------- 里程碑 ---------- */
  function openMsPickerDialog() {
    if (!hasBaby) return;
    setMsPickOpen(true);
  }
  function openMsRecordDialog(itemId: string) {
    const item = catalog.find((x) => x.id === itemId);
    if (!item) {
      openMsPickerDialog();
      return;
    }
    if (item.recorded) {
      toast('「' + item.title + '」已经记录过了，不能重复添加', 'err');
      return;
    }
    setMsRec({ key: ++dialogSeq.current, itemId });
  }
  function openMsDialog(id: string) {
    const m = catalog.find((x) => x.id === id);
    if (!m || !m.recorded) {
      toast('找不到这条里程碑记录', 'err');
      return;
    }
    setMsDetailId(id);
  }
  const saveMsRecord = async (itemId: string, date: string, note: string, art: string | null, photoMediaId: string | null) => {
    const item = catalog.find((x) => x.id === itemId);
    if (!item) return;
    try {
      await apiPost('/api/milestones/' + itemId + '/record', { date, note, art, photoMediaId });
      setMsRec(null);
      await refresh();
      toast('「' + item.title + '」已记录，不会重复添加', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };
  const addMsItem = async (title: string, age: string) => {
    try {
      await apiPost('/api/babies/' + babyDetail!.id + '/milestones', { title, age });
      await refresh();
      toast('已添加固定项目「' + title + '」', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
      throw e;
    }
  };
  const editMsItem = async (id: string, title: string, age: string) => {
    try {
      await apiPatch('/api/milestones/' + id, { title, age });
      await refresh();
      toast('已保存修改', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
      throw e;
    }
  };
  const deleteMsItem = async (id: string) => {
    const item = catalog.find((x) => x.id === id);
    try {
      await apiDelete('/api/milestones/' + id);
      await refresh();
      toast('已删除项目「' + (item?.title || '') + '」' + (item?.recorded ? '及对应记录' : '') + '，图片文件已一并清理', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  /* ---------- 删除记录 / 疫苗 / 恢复 ---------- */
  const confirmDeleteRecord = async (id: string) => {
    const rec = records.find((r) => r.id === id);
    try {
      await apiDelete('/api/records/' + id);
      setConfirm(null);
      await refresh();
      toast('已删除，可在审计日志中查看', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
    void rec;
  };

  /* 清除里程碑记录：保留固定项目卡片，清空照片 / 时间 / 备注并删除时间线记录 */
  const clearMilestoneRecord = async (id: string) => {
    try {
      await apiDelete('/api/milestones/' + id + '/record');
      setConfirm(null);
      if (msDetailId === id) setMsDetailId(null);
      await refresh();
      toast('已清除记录：照片、时间和备注已移除，可重新记录', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const toggleVaccine = async (v: VaccineItem) => {
    try {
      await apiPatch('/api/vaccines/' + v.id, { done: !v.done });
      await refresh();
      toast(v.done ? '已取消完成「' + v.name + '」' : '已完成「' + v.name + '」', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };
  const changeVaccineDoneDate = async (v: VaccineItem, date: string) => {
    if (!date) return;
    try {
      await apiPatch('/api/vaccines/' + v.id, { doneDate: date });
      await refresh();
      toast('完成日期已更新', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };
  const deleteVaccine = async (id: string) => {
    const v = (babyDetail?.vaccines || []).find((x) => x.id === id);
    try {
      await apiDelete('/api/vaccines/' + id);
      setConfirm(null);
      await refresh();
      toast('已删除疫苗项「' + (v?.name || '') + '」', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  /* ---------- 数据管理：导出 / 导入 ---------- */
  const exportPlan = (scope: string) => {
    if (scope === 'all' || !babiesList.some((b) => b.id === scope)) {
      return { label: '全部宝宝', meta: `含 ${babiesList.length} 位宝宝 · 全部档案、记录、里程碑、疫苗与图片` };
    }
    const b = babiesList.find((x) => x.id === scope)!;
    return { label: b.name, meta: `仅 ${b.name} 的档案、记录、里程碑、疫苗与图片` };
  };

  const runExport = async () => {
    if (exporting) return;
    const scope = exportScope === 'all' || !babiesList.some((b) => b.id === exportScope) ? 'all' : exportScope;
    setExporting(true);
    setExportProg(6);
    setExportState('正在服务端打包数据库、媒体与 manifest…');
    let p = 6;
    if (exportTimer.current !== null) window.clearInterval(exportTimer.current);
    exportTimer.current = window.setInterval(() => {
      p = Math.min(88, p + 7 + Math.random() * 6);
      setExportProg(p);
    }, 140);
    try {
      const res = await fetch('/api/export?scope=' + encodeURIComponent(scope));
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
      if (exportTimer.current !== null) window.clearInterval(exportTimer.current);
      exportTimer.current = null;
      setExportProg(100);
      downloadBlob(blob, fileName);
      setExportState(
        <>
          <b className="ok-color">
            <Icon name="check" size="14px" /> 导出完成
          </b>
          ：{fileName}（{formatSize(blob.size)}），已开始下载
        </>,
      );
      toast('zip 已导出并开始下载', 'ok');
      await refresh();
    } catch (e) {
      if (exportTimer.current !== null) window.clearInterval(exportTimer.current);
      exportTimer.current = null;
      setExportProg(null);
      setExportState(
        <b className="err-color">
          <Icon name="alert" size="14px" /> 导出失败：{errMsg(e)}
        </b>,
      );
      toast(errMsg(e), 'err');
    } finally {
      setExporting(false);
    }
  };

  const startImport = async () => {
    if (!importFile) {
      toast('请先选择要导入的 zip 文件', 'err');
      return;
    }
    if (importing) return;
    setImporting(true);
    setImportProg(6);
    setImportState('正在上传数据包…');
    let p = 6;
    if (importTimer.current !== null) window.clearInterval(importTimer.current);
    importTimer.current = window.setInterval(() => {
      p = Math.min(90, p + 6 + Math.random() * 5);
      setImportProg(p);
    }, 160);
    try {
      const form = new FormData();
      form.append('file', importFile, importFile.name);
      form.append('strategy', importStrategy);
      const r = await api<{ kind?: 'export' | 'backup'; restored?: boolean; added: number; skipped: number; overwritten: number; preBackup: string; scopeName: string }>('/api/import', { method: 'POST', body: form });
      if (importTimer.current !== null) window.clearInterval(importTimer.current);
      importTimer.current = null;
      setImportProg(100);
      if (r.kind === 'backup') {
        setImportState(
          <>
            <b className="ok-color">
              <Icon name="check" size="14px" /> 已从备份全量恢复
            </b>
            ：{r.scopeName || '备份包'}；恢复前自动备份已生成（{r.preBackup}），原数据仍可从备份列表切回
          </>,
        );
        toast('备份包已全量恢复（恢复前已自动备份：' + r.preBackup + '）', 'ok');
      } else {
        setImportState(
          <>
            <b className="ok-color">
              <Icon name="check" size="14px" /> 导入完成
            </b>
            ：新增 {r.added} 条、覆盖 {r.overwritten} 条、跳过 {r.skipped} 条；导入前自动备份已生成（{r.preBackup}）
          </>,
        );
        toast('导入完成：新增 ' + r.added + ' 条，覆盖 ' + r.overwritten + ' 条，跳过 ' + r.skipped + ' 条', 'ok');
      }
      setImportFile(null);
      if (importFileRef.current) importFileRef.current.value = '';
      await refresh();
    } catch (e) {
      if (importTimer.current !== null) window.clearInterval(importTimer.current);
      importTimer.current = null;
      setImportProg(null);
      setImportState(
        <b className="err-color">
          <Icon name="alert" size="14px" /> 导入失败：{errMsg(e)}
        </b>,
      );
      toast(errMsg(e), 'err');
    } finally {
      setImporting(false);
    }
  };

  /* ---------- 备份 ---------- */
  const runBackup = async () => {
    if (backupRunning) return;
    setBackupRunning(true);
    try {
      const r = await apiPost<{ backup: { name: string } }>('/api/backups', { note: '手动备份' });
      await refresh();
      toast('备份成功：' + r.backup.name + '（保留最近 3 份）', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBackupRunning(false);
    }
  };

  const doRestore = async (name: string) => {
    setConfirm(null);
    setRestoring(true);
    try {
      await apiPost('/api/restore', { name });
      await refresh();
      toast('已从 ' + name + ' 恢复，恢复前已自动备份当前数据', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setRestoring(false);
    }
  };

  const deleteBackup = async (name: string) => {
    try {
      await apiDelete('/api/backups/' + encodeURIComponent(name));
      setConfirm(null);
      await refresh();
      toast('已删除备份 ' + name + '（备份文件与元数据已从磁盘移除）', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  /* ---------- 设置 ---------- */
  const saveDevice = async () => {
    const dn = setDeviceInput.trim();
    if (!dn) {
      toast('设备名不能为空', 'err');
      deviceRef.current?.focus();
      return;
    }
    try {
      const r = await apiPatch<{ settings: ApiSettings }>('/api/settings', { deviceName: dn });
      setState((prev) => (prev ? { ...prev, settings: r.settings } : prev));
      await refresh();
      toast('设备已重命名为「' + dn + '」', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  /* ---------- 通用片段 ---------- */
  const pageHead = (title: ReactNode, sub: ReactNode, actions?: ReactNode) => (
    <div className="page-head">
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </div>
  );

  const recMediaHtml = (r: Rec) => {
    if (r.photo) return <img className="photo-thumb" src={r.photo} alt="记录照片" />;
    if (r.media) return <Art kind={r.media} />;
    return null;
  };
  const msMediaHtml = (m: MilestoneItem) => {
    if (m.photo) return <img className="photo-thumb" src={m.photo} alt={m.title + ' 的照片'} />;
    if (m.media) return <Art kind={m.media} />;
    return null;
  };
  const recordedMs = () =>
    catalog
      .filter((x) => x.recorded)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const addBabyCta = (compact = false) => (
    <div className="card" style={{ padding: 0 }}>
      <div className="empty" style={{ padding: compact ? '22px 16px' : '40px 20px' }}>
        <span style={{ width: 150 }} aria-hidden="true">
          <Mascot kind="rabbit" size={110} />
        </span>
        <span className="empty__title">还没有宝宝档案</span>
        <span style={{ fontSize: 13.5, maxWidth: '40ch' }}>
          添加第一个宝宝后，会自动带上一份国家免疫规划疫苗清单和 24 项里程碑模板，可以随时修改。
        </span>
        <button type="button" className="btn btn--primary" id="addFirstBaby" onClick={() => openProfile(null)}>
          <Icon name="plus" size="18px" />
          添加宝宝
        </button>
      </div>
    </div>
  );

  /* ---------- 页面：概览 ---------- */
  const renderOverview = () => {
    if (!hasBaby || !babyDetail) {
      return (
        <>
          {pageHead('宝宝概览', '欢迎使用宝宝成长记')}
          {addBabyCta()}
        </>
      );
    }
    const todayRecs = records.filter((r) => (r.date || today) === today);
    const todayFeeds = todayRecs.filter((r) => r.type === 'feed').length;
    const todaySleep = todayRecs.filter((r) => r.type === 'sleep').length;
    const todayDiaper = todayRecs.filter((r) => r.type === 'diaper').length;
    const latest = todayRecs.slice().sort((a, c) => (a.time < c.time ? 1 : a.time > c.time ? -1 : 0)).slice(0, 5);
    const doneN = recordedMs().length;
    const latestBackup = backups[0];
    return (
      <>
        {pageHead('宝宝概览', '一眼看清' + baby.name + '今天和最近的情况')}
        <div
          className="card hero-baby tl-row--clickable"
          role="button"
          tabIndex={0}
          aria-label="打开宝宝档案"
          title="点击查看 / 编辑宝宝档案"
          onClick={() => openProfile(baby.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openProfile(baby.id);
            }
          }}
        >
          <span className="hero-baby__avatar" aria-hidden="true">
            {babyDetail.avatarUrl ? <img src={babyDetail.avatarUrl} alt="宝宝头像" /> : <Mascot kind={baby.art} size={84} />}
          </span>
          <div>
            <h3>
              {baby.name} <span className="badge badge--y">{baby.age}</span>
              {babyDetail.bloodType ? <span className="badge badge--c">血型 {babyDetail.bloodType}</span> : null}
            </h3>
            <p>
              {baby.meta} · 出生 {baby.birth} · 已记录 {doneN} / {catalog.length} 个里程碑 · 点击卡片查看宝宝档案
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            id="ovAdd"
            onClick={(e) => {
              e.stopPropagation();
              openRecordDialog(null);
            }}
          >
            <Icon name="plus" size="18px" />
            新增记录
          </button>
        </div>
        <div className="cols-4">
          <div className="card stat-tile">
            <span className="stat-tile__v od-nowrap">{baby.weight != null ? baby.weight.toFixed(1) + ' ' : '— '}<small>kg</small></span>
            <span className="stat-tile__l">最近体重 · 来自身高体重记录</span>
          </div>
          <div className="card stat-tile">
            <span className="stat-tile__v od-nowrap">{baby.height != null ? baby.height.toFixed(1) + ' ' : '— '}<small>cm</small></span>
            <span className="stat-tile__l">最近身高 · 来自身高体重记录</span>
          </div>
          <div className="card stat-tile">
            <span className="stat-tile__v od-nowrap">
              {baby.teeth} <small>颗乳牙</small>
            </span>
            <span className="stat-tile__l">已萌出 · 共 20 颗</span>
          </div>
          <div className="card stat-tile">
            <span className="stat-tile__v od-nowrap">
              {doneN} <small>/ {catalog.length}</small>
            </span>
            <span className="stat-tile__l">已记录的里程碑</span>
          </div>
        </div>
        <div className="cols-236">
          <section className="card">
            <div className="sec-head">
              <h3 className="sec-title">
                <Icon name="today" size="20px" />
                今日记录
              </h3>
              <div className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
                <span className="badge badge--b">喂养 {todayFeeds} 次</span>
                <span className="badge badge--m">睡眠 {todaySleep} 段</span>
                <span className="badge badge--y">拉便 {todayDiaper} 次</span>
              </div>
            </div>
            {latest.length ? (
              <div className="backup-list">
                {latest.map((r) => {
                  const m = typeMeta(r.type);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className="backup-item catalog-click"
                      style={{ textAlign: 'left', width: '100%' }}
                      onClick={() => openRecordDetail(r.id)}
                      title="查看记录详情"
                    >
                      <span className={'backup-item__ico tone-' + m.tone}>
                        <Icon name={m.icon} size="18px" />
                      </span>
                      <span className="backup-item__text">
                        <span className="backup-item__name">{r.title}</span>
                        <span className="backup-item__meta">
                          {r.time} · {m.label} · {r.source}
                        </span>
                      </span>
                      <Icon name="chevron-right" size="16px" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="empty" style={{ padding: '22px 12px' }}>
                <span className="empty__title">今天还没有记录</span>
                <span style={{ fontSize: 13.5 }}>点右上角“新增记录”开始记一笔。</span>
              </div>
            )}
          </section>
          <div className="od-stack" style={{ '--od-gap': '18px' } as CSSProperties}>
            <section className="card">
              <div className="sec-head">
                <h3 className="sec-title">
                  <Icon name="milestone" size="20px" />
                  最近里程碑
                </h3>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => goPage('milestones')}>
                  全部
                  <Icon name="chevron-right" size="14px" />
                </button>
              </div>
              {recordedMs().length ? (
                <div>
                  {recordedMs()
                    .slice(0, 3)
                    .map((m) => (
                      <div key={m.id} className="ms-mini__row">
                        <span className="ms-mini__date">{m.date}</span>
                        <span style={{ fontWeight: 700, fontSize: 14 }}>{m.title}</span>
                        <button type="button" className="icon-btn icon-btn--plain" aria-label={'查看 ' + m.title} onClick={() => openMsDialog(m.id)}>
                          <Icon name="chevron-right" size="18px" />
                        </button>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="card-sub">还没有记录里程碑，去“里程碑”页选一个固定项目开始吧。</p>
              )}
            </section>
            <section className="card">
              <div className="sec-head">
                <h3 className="sec-title">
                  <Icon name="cloud" size="20px" />
                  备份状态
                </h3>
                <span className={'badge ' + (latestBackup ? 'badge--m' : 'badge--y')}>{latestBackup ? '正常' : '未备份'}</span>
              </div>
              <p className="card-sub">
                {latestBackup
                  ? `最近备份：${latestBackup.createdAt}（${latestBackup.note}）· 已保留 ${backups.length} / 3 份，更旧的自动清理。`
                  : '还没有备份。每日 03:00 自动备份，保留最近 3 份；也可以现在手动备份一次。'}
              </p>
              <div className="od-cluster" style={{ '--od-gap': '8px', marginTop: 10 } as CSSProperties}>
                <button type="button" className="btn btn--sm" onClick={() => goPage('data')}>
                  数据管理与备份
                  <Icon name="chevron-right" size="14px" />
                </button>
                <button type="button" className="btn btn--primary btn--sm" disabled={backupRunning} onClick={runBackup}>
                  <Icon name="cloud" size="16px" />
                  {backupRunning ? '正在备份…' : '立即备份'}
                </button>
              </div>
            </section>
          </div>
        </div>
      </>
    );
  };

  /* ---------- 页面：时间线 ---------- */
  const askDelete = (id: string) => setConfirm({ kind: 'delete-record', id });

  const renderTimeline = () => {
    if (!hasBaby) {
      return (
        <>
          {pageHead('时间线', '全部记录按日期分隔展示，可搜索时间、分类或标题备注')}
          {addBabyCta()}
        </>
      );
    }
    const list = tlList;
    const filtered = !!(timelineQuery.trim() || selectedDate || timelineFilter);
    const shown = list.slice(0, tlInc.limit);
    const groups = groupByDate(shown, today);
    const totals = new Map<string, number>();
    for (const r of list) {
      const d = r.date || today;
      totals.set(d, (totals.get(d) || 0) + 1);
    }
    const clearFilters = () => {
      setTimelineFilter('');
      setTimelineQuery('');
      setSelectedDate('');
    };

    const tableRow = (r: Rec) => {
      const m = typeMeta(r.type);
      return (
        <div
          key={r.id}
          className="tl-row tl-row--clickable"
          role="button"
          tabIndex={0}
          aria-label={'查看记录详情：' + r.title}
          onClick={() => openRecordDetail(r.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openRecordDetail(r.id);
            }
          }}
        >
          <span className="tl-row__time">{r.time}</span>
          <span className={'type-tag tone-' + m.tone}>
            <Icon name={m.icon} size="15px" />
            {m.label}
          </span>
          <div className="tl-row__main">
            <span className="tl-row__title">{r.title}</span>
            <span className="tl-row__detail">{r.detail || '—'}</span>
          </div>
          {r.media || r.photo ? (
            <div className="tl-row__media">
              <span className="art-thumb">{recMediaHtml(r)}</span>
              <span>{r.source === 'AI' ? 'AI 来源' : r.source}</span>
            </div>
          ) : (
            <div className="tl-row__media">
              <span className="badge badge--muted">{r.source}</span>
            </div>
          )}
          <div className="tl-row__actions">
            {r.type !== 'tooth' ? (
              <button
                type="button"
                className="icon-btn icon-btn--plain"
                aria-label={'编辑 ' + r.title}
                onClick={(e) => {
                  e.stopPropagation();
                  openRecordDialog(r.id);
                }}
              >
                <Icon name="pencil" size="18px" />
              </button>
            ) : null}
            <button
              type="button"
              className="icon-btn icon-btn--plain"
              aria-label={'删除 ' + r.title}
              style={{ color: 'var(--danger)' }}
              onClick={(e) => {
                e.stopPropagation();
                askDelete(r.id);
              }}
            >
              <Icon name="trash" size="18px" />
            </button>
          </div>
        </div>
      );
    };

    const cardRow = (r: Rec) => {
      const m = typeMeta(r.type);
      return (
        <article
          key={r.id}
          className="card tl-card-d tl-row--clickable"
          role="button"
          tabIndex={0}
          aria-label={'查看记录详情：' + r.title}
          onClick={() => openRecordDetail(r.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openRecordDetail(r.id);
            }
          }}
        >
          {r.media || r.photo ? (
            <span className="art-thumb">{recMediaHtml(r)}</span>
          ) : (
            <span
              className="art-thumb"
              style={{ background: 'var(--surface-2)', display: 'grid', placeItems: 'center', border: '2px solid var(--line)', borderRadius: '12px 14px 13px 15px', aspectRatio: '4/3' }}
            >
              <span className={'tone-' + m.tone} style={{ display: 'inline-flex', width: 44, height: 44, alignItems: 'center', justifyContent: 'center', border: '1.5px solid var(--line)', borderRadius: 13 }}>
                <Icon name={m.icon} size="22px" />
              </span>
            </span>
          )}
          <div className="tl-card-d__body">
            <div className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
              <span className={'type-tag tone-' + m.tone}>
                <Icon name={m.icon} size="14px" />
                {m.label}
              </span>
              <span className="tl-row__time">{r.time}</span>
            </div>
            <span className="tl-row__title">{r.title}</span>
            <span className="tl-row__detail">{r.detail || '—'}</span>
            <div className="od-cluster" style={{ '--od-gap': '4px', marginTop: 4 } as CSSProperties}>
              <span className="badge badge--muted">{r.source}</span>
              <span className="od-fill" />
              <button
                type="button"
                className="icon-btn icon-btn--plain od-touch"
                aria-label="编辑"
                onClick={(e) => {
                  e.stopPropagation();
                  openRecordDialog(r.id);
                }}
              >
                <Icon name="pencil" size="17px" />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--plain od-touch"
                aria-label="删除"
                style={{ color: 'var(--danger)' }}
                onClick={(e) => {
                  e.stopPropagation();
                  askDelete(r.id);
                }}
              >
                <Icon name="trash" size="17px" />
              </button>
            </div>
          </div>
        </article>
      );
    };

    let rows: ReactNode;
    if (!list.length) {
      rows = (
        <div className="card" style={{ padding: 0 }}>
          <div className="empty">
            <span style={{ width: 170 }} aria-hidden="true">
              <Art kind="empty" />
            </span>
            <span className="empty__title">{records.length === 0 ? '还没有记录' : '没有符合条件的记录'}</span>
            <span style={{ fontSize: '13.5' }}>
              {records.length === 0 ? '点右上角“新增记录”记第一笔吧。' : '换个关键词或筛选条件试试；搜索支持时间（如 08:30）、分类（如 喂养）和标题备注模糊匹配。'}
            </span>
            {filtered ? (
              <button type="button" className="btn btn--sm" id="tlClear" onClick={clearFilters}>
                清空筛选
              </button>
            ) : null}
          </div>
        </div>
      );
    } else {
      rows = (
        <div className="tl-groups">
          {groups.map((g) => (
            <section key={g.date} className="tl-group" aria-label={dateLabelYMD(g.date)}>
              <div className="tl-day">
                <span className="tl-day__label">
                  <Icon name="today" size="16px" />
                  {dateLabelYMD(g.date)}
                  {g.date === today ? <span className="badge badge--y">今天</span> : null}
                </span>
                <span className="tl-day__count">{totals.get(g.date) || g.items.length} 条</span>
                <span className="tl-day__week">周{weekdayCN(g.date)}</span>
              </div>
              {timelineView === 'table' ? <div className="tl-table">{g.items.map(tableRow)}</div> : <div className="tl-cards">{g.items.map(cardRow)}</div>}
            </section>
          ))}
          <div className="tl-more" ref={tlInc.sentinelRef}>
            {tlInc.hasMore ? (
              <button type="button" className="btn btn--ghost btn--sm tl-more__btn" id="tlLoadMore" onClick={tlInc.loadMore}>
                <Icon name="chevron-down" size="15px" />
                已显示 {shown.length} / {list.length} 条 · 向下滚动或点此加载更多
              </button>
            ) : (
              <span className="tl-more__hint">已显示全部 {list.length} 条记录</span>
            )}
          </div>
        </div>
      );
    }

    return (
      <>
        {pageHead(
          '时间线',
          '共 ' + records.length + ' 条记录' + (filtered ? ' · 当前筛选 ' + list.length + ' 条' : '') + ' · 默认显示全部，按日期分隔，表格和卡片两种视图',
          <>
            <button type="button" className="btn" id="tlViewBtn" onClick={() => setTimelineView((v) => (v === 'table' ? 'cards' : 'table'))}>
              <Icon name={timelineView === 'table' ? 'image' : 'note'} size="17px" />
              {timelineView === 'table' ? '切换到卡片视图' : '切换到表格视图'}
            </button>
            <button type="button" className="btn btn--primary" id="tlAddBtn" onClick={() => openRecordDialog(null)}>
              <Icon name="plus" size="18px" />
              新增记录
            </button>
          </>,
        )}
        <div className="filters tl-toolbar tl-toolbar--one" role="search" aria-label="搜索与筛选时间线">
          <div className="search-wrap">
            <Icon name="search" size="18px" />
            <input
              className="input"
              id="tlSearch"
              type="search"
              placeholder="搜索时间、分类或标题备注，如 08:30 / 喂养 / 拍手"
              value={timelineQuery}
              onChange={(e) => setTimelineQuery(e.target.value)}
              aria-label="搜索记录（支持时间、分类、模糊查询）"
            />
          </div>
          <DatePickButton value={selectedDate} onChange={setSelectedDate} ariaLabel="按日期筛选" placeholder="全部日期" id="tlDate" className="tl-date" title="按日期筛选：点击按钮任意位置选择日期" />
          {selectedDate ? (
            <button type="button" className="icon-btn icon-btn--plain tl-date__clear" id="tlDateClear" aria-label="清除日期筛选" title="清除日期筛选" onClick={() => setSelectedDate('')}>
              <Icon name="close" size="16px" />
            </button>
          ) : null}
          <PillSelect
            className="tl-cat"
            id="tlType"
            value={timelineFilter}
            onChange={(v) => setTimelineFilter(v as '' | RecType)}
            ariaLabel="按分类筛选"
            title="按分类筛选"
            options={[{ value: '', label: '全部分类' }, ...TYPE_KEYS.map((t) => ({ value: t, label: TYPES[t].label }))]}
          />
          <button
            type="button"
            className="btn btn--sm sort-toggle"
            id="sortToggle"
            aria-label={sortOrder === 'desc' ? '当前按时间倒序，点击切换为正序' : '当前按时间正序，点击切换为倒序'}
            onClick={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
          >
            <Icon name="swap" size="16px" />
            {sortOrder === 'desc' ? '时间倒序' : '时间正序'}
          </button>
        </div>
        <div className="list-scroll" id="tlListScroll" ref={tlScrollRef}>
          {rows}
        </div>
      </>
    );
  };

  /* ---------- 页面：统计（小组件可用 ↑ ↓ 人工排序，顺序存本机 localStorage） ---------- */
  const renderStats = () => {
    if (!hasBaby) {
      return (
        <>
          {pageHead('统计图表', '身高、体重、睡眠作息与次数统计')}
          {addBabyCta()}
        </>
      );
    }
    const stats = computeBabyStats(records, today);
    const hRange = chartRange(stats.height, 1.5, 4);
    const wRange = chartRange(stats.weight, 0.4, 1.5);
    const totalFeeds = stats.feedCounts.reduce((a, b) => a + b, 0);
    const totalDiapers = stats.diaperCounts.reduce((a, b) => a + b, 0);
    const emptyBlock = (text: string) => (
      <div className="chart-empty">
        <Mascot kind="rabbit" size={64} />
        <span>{text}</span>
      </div>
    );
    const order = statOrder.order;
    const total = order.length;

    const head = (id: StatWidgetId, title: ReactNode, note: ReactNode, extra?: ReactNode) => (
      <div className="sec-head">
        <h3 className="sec-title">{title}</h3>
        <div className="sec-head__right">
          {note != null ? <span className="chart-note">{note}</span> : null}
          {extra}
          <WidgetTools index={order.indexOf(id)} total={total} name={STAT_WIDGETS.find((w) => w.id === id)?.name || ''} onMove={(d) => statOrder.move(id, d)} />
        </div>
      </div>
    );

    const renderWidget = (id: StatWidgetId): ReactNode => {
      if (id === 'vaccine') {
        return (
          <section className="card chart-card" id="statsVaccine" data-card="vaccine">
            {head(
              'vaccine',
              <>
                <Icon name="vaccine" size="20px" />
                疫苗接种情况
              </>,
              null,
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => goPage('vaccines')}>
                全部疫苗
                <Icon name="chevron-right" size="14px" />
              </button>,
            )}
            <VaccineBrief vaccines={babyDetail.vaccines} birthDate={babyDetail.birthDate} today={today} variant="desktop" />
            <p className="card-sub">只显示三条：上次接种的疫苗，以及按计划日期离今天最近的两支待接种疫苗和计划接种时间。</p>
          </section>
        );
      }
      if (id === 'height') {
        return (
          <section className="card chart-card" data-card="height">
            {head('height', '身高曲线', stats.height.length ? stats.height.length + ' 条记录' : '暂无记录')}
            <div className="legend">
              <span>
                <i style={{ background: 'var(--blue)' }} />
                身高 cm
              </span>
            </div>
            {stats.height.length ? (
              <DesktopLineChart W={560} H={250} names="身高曲线" series={[{ color: 'var(--blue)', min: hRange.min, max: hRange.max, points: stats.height }]} />
            ) : (
              emptyBlock('还没有身高记录 · 在“新增记录 → 身高体重”里记一次')
            )}
            {stats.height.length ? (
              <p className="card-sub">
                最新身高 {stats.height[stats.height.length - 1].v} cm
                {stats.height.length > 1 ? ' · 首末相差 ' + (stats.height[stats.height.length - 1].v - stats.height[0].v).toFixed(1) + ' cm' : ''}
              </p>
            ) : null}
          </section>
        );
      }
      if (id === 'weight') {
        return (
          <section className="card chart-card" data-card="weight">
            {head('weight', '体重曲线', stats.weight.length ? stats.weight.length + ' 条记录' : '暂无记录')}
            <div className="legend">
              <span>
                <i style={{ background: 'var(--mint)' }} />
                体重 kg
              </span>
            </div>
            {stats.weight.length ? (
              <DesktopLineChart W={560} H={250} names="体重曲线" series={[{ color: 'var(--mint)', min: wRange.min, max: wRange.max, points: stats.weight }]} />
            ) : (
              emptyBlock('还没有体重记录 · 在“新增记录 → 身高体重”里记一次')
            )}
            {stats.weight.length ? (
              <p className="card-sub">
                最新体重 {stats.weight[stats.weight.length - 1].v} kg
                {stats.weight.length > 1 ? ' · 首末相差 ' + (stats.weight[stats.weight.length - 1].v - stats.weight[0].v).toFixed(1) + ' kg' : ''}
              </p>
            ) : null}
          </section>
        );
      }
      if (id === 'sleep') {
        return (
          <section className="card chart-card" data-card="sleep">
            {head('sleep', '睡眠作息', '最近 7 天 · 每行一天（00:00 → 24:00，24 小时制）')}
            <div className="legend">
              <span>
                <i style={{ background: 'var(--blue)' }} />
                夜睡
              </span>
              <span>
                <i style={{ background: 'var(--yellow)' }} />
                小睡
              </span>
              <span>
                <span className="legend-dot" />
                起夜次数（每行右侧）
              </span>
            </div>
            {stats.sleepDays.length ? (
              <>
                <SleepRhythmChart days={stats.sleepDays} />
                <p className="card-sub">
                  平均 {stats.avgSleep.hours} 小时 / 天 · 平均起夜 {stats.avgSleep.wakes} 次 · 跨夜睡眠按天拆分（例如 24 日 21:00–24:00 记在 24 日，25 日 00:00–08:00 记在 25 日）· 悬停条形可看具体起止时间
                </p>
              </>
            ) : (
              emptyBlock('最近 7 天还没有睡眠记录 · 在“新增记录 → 睡眠”里记一次（选好小睡 / 夜睡）')
            )}
          </section>
        );
      }
      if (id === 'feed') {
        return (
          <section className="card chart-card" data-card="feed">
            {head('feed', '喂养次数', '最近 7 天 · 共 ' + totalFeeds + ' 次')}
            <DesktopBarChart W={380} H={230} labels={stats.weekLabels} values={stats.feedCounts} color="var(--blue)" />
            <p className="card-sub">{totalFeeds ? '按每天记录的喂养条数统计' : '最近 7 天还没有喂养记录'}</p>
          </section>
        );
      }
      if (id === 'diaper') {
        return (
          <section className="card chart-card" data-card="diaper">
            {head('diaper', '排便次数', '最近 7 天 · 共 ' + totalDiapers + ' 次')}
            <DesktopBarChart W={380} H={230} labels={stats.weekLabels} values={stats.diaperCounts} color="var(--yellow)" />
            <p className="card-sub">{totalDiapers ? '按每天记录的拉便条数统计' : '最近 7 天还没有拉便记录'}</p>
          </section>
        );
      }
      if (id === 'teeth') {
        return (
          <section className="card chart-card stat-tooth" data-card="teeth">
            {head('teeth', '牙齿成长', '已长 ' + baby.teeth + ' / 20 颗')}
            <ToothPanel baby={baby} sel={[]} onSelChange={() => {}} menuId={null} onMenuChange={() => {}} onAdd={() => {}} onDelete={() => {}} onDateChange={() => {}} toast={toast} layout="stack" readOnly />
            <p className="card-sub">{baby.teeth ? '点「新增记录 → 出牙」可修改萌出日期或删除记录。' : '还没有萌出记录 · 点右上角「新增记录 → 出牙」记下第一颗小牙。'}</p>
          </section>
        );
      }
      return (
        <section className="card chart-card" data-card="milestone">
          {head('milestone', '里程碑', '最近 5 个')}
          {recordedMs().length ? (
            <div>
              {recordedMs()
                .slice(0, 5)
                .map((m) => (
                  <div key={m.id} className="ms-mini__row">
                    <span className="ms-mini__date">{m.date}</span>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{m.title}</span>
                    <span className="tone-c" style={{ display: 'inline-flex', width: 30, height: 30, alignItems: 'center', justifyContent: 'center', border: '1.5px solid var(--line)', borderRadius: '10px 12px 11px 13px' }}>
                      <Icon name="milestone" size="16px" />
                    </span>
                  </div>
                ))}
            </div>
          ) : (
            <p className="card-sub">还没有已记录的里程碑。</p>
          )}
        </section>
      );
    };

    return (
      <>
        {pageHead(
          '统计图表',
          baby.name + ' · 身高、体重分开看，睡眠按时间段与起夜次数展开（全部来自真实记录）· 小组件可用 ↑ ↓ 调整顺序',
          <button
            type="button"
            className="btn btn--sm"
            id="statsRefresh"
            disabled={statsRefreshing}
            onClick={async () => {
              if (statsRefreshing) return;
              setStatsRefreshing(true);
              await refresh();
              window.setTimeout(() => {
                setStatsRefreshing(false);
                toast('统计已刷新', 'info');
              }, 500);
            }}
          >
            {statsRefreshing ? (
              <span className="spin" style={{ display: 'inline-flex' }}>
                <Icon name="refresh" size="16px" />
              </span>
            ) : (
              <Icon name="refresh" size="16px" />
            )}
            {statsRefreshing ? '刷新中…' : '刷新数据'}
          </button>,
        )}
        <div className="list-scroll" id="statsScroll">
          <div className="stats-grid">
            {order.map((id) => {
              const meta = STAT_WIDGETS.find((w) => w.id === id);
              if (!meta) return null;
              return (
                <div key={id} className={'stat-w stat-w--' + meta.span} data-stat-widget={id} style={{ '--i': order.indexOf(id) } as CSSProperties}>
                  {renderWidget(id)}
                </div>
              );
            })}
          </div>
        </div>
      </>
    );
  };

  /* ---------- 页面：里程碑 ---------- */
  const renderMilestones = () => {
    if (!hasBaby) {
      return (
        <>
          {pageHead('里程碑', '固定项目来自《0-6 岁儿童发育行为评估表》社交行为列')}
          {addBabyCta()}
        </>
      );
    }
    const all = catalog;
    const done = all.filter((x) => x.recorded);
    const todo = all.filter((x) => !x.recorded);
    const list = msFilter === 'done' ? done : msFilter === 'todo' ? todo : all;
    let grid: ReactNode;
    if (!list.length) {
      grid = (
        <div className="card" style={{ padding: 0 }}>
          <div className="empty">
            <span style={{ width: 170 }}>
              <Art kind="balloon" />
            </span>
            <span className="empty__title">{msFilter === 'todo' ? '所有项目都记录完成啦' : msFilter === 'done' ? '还没有记录里程碑' : '还没有里程碑项目'}</span>
            <span>
              {msFilter === 'todo' ? '可以在“管理项目”里添加新的固定项目。' : msFilter === 'done' ? '点右上角“记录里程碑”，从固定项目里选一个开始。' : '点右上角“管理项目”添加。'}
            </span>
          </div>
        </div>
      );
    } else {
      grid = (
        <div className="ms-grid stagger">
          {list.map((m) => {
            if (m.recorded) {
              const mediaHtml = msMediaHtml(m);
              return (
                <div
                  key={m.id}
                  className="card ms-tile ms-tile--recorded ms-tile--clickable"
                  role="button"
                  tabIndex={0}
                  onClick={() => openMsDialog(m.id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openMsDialog(m.id);
                    }
                  }}
                >
                  {mediaHtml ? (
                    <span className="art-thumb ms-tile__media" style={{ display: 'block' }}>
                      {mediaHtml}
                    </span>
                  ) : (
                    <span className="art-thumb ms-tile__ph" style={{ display: 'grid', placeItems: 'center', background: 'var(--surface-2)', border: '2px dashed var(--line-soft)', borderRadius: 12 }}>
                      <Mascot kind="rabbit" size={74} />
                    </span>
                  )}
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm ms-tile__clear"
                    id={'msClearBtn-' + m.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirm({ kind: 'clear-ms', id: m.id });
                    }}
                    title="清除记录（保留里程碑卡片，清空照片、时间和备注）"
                    aria-label={'清除「' + m.title + '」的记录'}
                  >
                    <Icon name="trash" size="13px" />
                    清除记录
                  </button>
                  <span className="ms-tile__body">
                    <span className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
                      <span className="badge badge--y">{m.age}</span>
                      <span className="badge badge--m">
                        <Icon name="check" size="13px" />
                        已记录
                      </span>
                      <span className="badge badge--muted num">{m.date}</span>
                    </span>
                    <span className="ms-tile__title">{m.title}</span>
                    <span className="ms-tile__note od-clamp-2">{m.note || '暂无备注'}</span>
                  </span>
                </div>
              );
            }
            return (
              <div key={m.id} className="card ms-tile ms-tile--todo">
                <span className="art-thumb ms-tile__ph">
                  <b>还没记录</b>
                  <span>
                    {m.age} · {m.group}
                  </span>
                </span>
                <span className="ms-tile__body">
                  <span className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
                    <span className="badge badge--y">{m.age}</span>
                    <span className="badge badge--muted">未记录</span>
                  </span>
                  <span className="ms-tile__title">{m.title}</span>
                  <span className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
                    <span className="card-sub od-fill">每个宝宝只能记录一次</span>
                    <button type="button" className="btn btn--primary btn--sm" onClick={() => openMsRecordDialog(m.id)}>
                      <Icon name="plus" size="15px" />
                      去记录
                    </button>
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      );
    }
    return (
      <>
        {pageHead(
          '里程碑',
          '和' + baby.name + '一起收藏的小小时刻 · 固定项目来自《0-6 岁儿童发育行为评估表》社交行为列，每项只能记录一次',
          <>
            <button type="button" className="btn" id="msManageBtn" onClick={() => setMsManageOpen(true)}>
              <Icon name="pencil" size="17px" />
              管理项目
            </button>
            <button type="button" className="btn btn--primary" id="msAddBtn" onClick={openMsPickerDialog}>
              <Icon name="plus" size="18px" />
              记录里程碑
            </button>
          </>,
        )}
        <div className="card ms-summary">
          <span className="ms-summary__num">
            {done.length} <small>/ {all.length} 项已记录</small>
          </span>
          <div className="progress">
            <div className="progress__bar" style={{ width: (all.length ? Math.round((done.length / all.length) * 100) : 0) + '%' }} />
          </div>
          <span className="card-sub">已记录的项目不可重复添加；仅支持添加照片</span>
        </div>
        <div className="filters" role="group" aria-label="筛选里程碑">
          <button type="button" className="chip chip--touch" aria-pressed={msFilter === 'all'} onClick={() => setMsFilter('all')}>
            全部项目 {all.length}
          </button>
          <button type="button" className="chip chip--touch" aria-pressed={msFilter === 'done'} onClick={() => setMsFilter('done')}>
            已记录 {done.length}
          </button>
          <button type="button" className="chip chip--touch" aria-pressed={msFilter === 'todo'} onClick={() => setMsFilter('todo')}>
            未记录 {todo.length}
          </button>
        </div>
        <div className="list-scroll" id="msListScroll">
          {grid}
        </div>
      </>
    );
  };

  /* ---------- 页面：疫苗接种 ---------- */
  const renderVaccines = () => {
    if (!hasBaby || !babyDetail) {
      return (
        <>
          {pageHead('疫苗接种', '按接种月份排好的待办清单')}
          {addBabyCta()}
        </>
      );
    }
    const { pending, done } = sortVaccines(babyDetail.vaccines, babyDetail.birthDate, today);
    const todayMs = new Date(today + 'T00:00:00').getTime();
    const row = (v: VaccineItem) => {
      const plan = babyDetail.birthDate ? addMonths(babyDetail.birthDate, v.month) : '';
      const overdueDays = !v.done && plan ? Math.floor((todayMs - new Date(plan + 'T00:00:00').getTime()) / 86400000) : 0;
      return (
        <div key={v.id} className={'card vaccine-row' + (v.done ? ' is-done' : '')} data-vaccine={v.id}>
          <button type="button" className="vaccine-check" aria-pressed={v.done} aria-label={v.done ? '取消完成 ' + v.name : '标记完成 ' + v.name} onClick={() => toggleVaccine(v)}>
            {v.done ? <Icon name="check" size="18px" /> : null}
          </button>
          <div className="vaccine-row__main">
            <div className="vaccine-row__name">
              {v.name}
              {v.dose ? <span className="badge badge--muted">{v.dose}</span> : null}
              {overdueDays > 0 ? <span className="badge badge--c">已逾期 {overdueDays} 天</span> : null}
              {v.done ? <span className="badge badge--m">已完成</span> : null}
            </div>
            <div className="vaccine-row__sub">
              <span>{v.month === 0 ? '出生时' : v.month + ' 月龄'}</span>
              {plan ? <span>· 计划 {plan}</span> : <span>· 未填出生日期，无法计算计划日期</span>}
              {v.note ? <span>· {v.note}</span> : null}
              {v.done && v.doneDate ? <span>· 完成于 {v.doneDate}</span> : null}
            </div>
          </div>
          {v.done ? (
            <input
              type="date"
              className="input vaccine-row__date"
              value={v.doneDate || ''}
              max={today}
              aria-label={'修改 ' + v.name + ' 的完成日期'}
              onChange={(e) => changeVaccineDoneDate(v, e.target.value)}
            />
          ) : null}
          <div className="vaccine-row__actions">
            <button type="button" className="icon-btn icon-btn--plain" aria-label={'编辑 ' + v.name} onClick={() => setVacDlg({ key: ++dialogSeq.current, item: v })}>
              <Icon name="pencil" size="17px" />
            </button>
            <button type="button" className="icon-btn icon-btn--plain" aria-label={'删除 ' + v.name} style={{ color: 'var(--danger)' }} onClick={() => setConfirm({ kind: 'delete-vaccine', id: v.id })}>
              <Icon name="trash" size="17px" />
            </button>
          </div>
        </div>
      );
    };
    return (
      <>
        {pageHead(
          '疫苗接种',
          baby.name + ' · 未完成按“计划接种日期距今天由近到远”排在上面，已完成按完成日期倒序排在下面',
          <button type="button" className="btn btn--primary" id="vacAddBtn" onClick={() => setVacDlg({ key: ++dialogSeq.current, item: null })}>
            <Icon name="plus" size="18px" />
            添加疫苗
          </button>,
        )}
        <div className="card ms-summary">
          <span className="ms-summary__num">
            {pending.length} <small>项待接种</small> · {done.length} <small>项已完成</small>
          </span>
          <div className="progress">
            <div className="progress__bar" style={{ width: (pending.length + done.length ? Math.round((done.length / (pending.length + done.length)) * 100) : 0) + '%' }} />
          </div>
          <span className="card-sub">手机端底部「疫苗」标签页可查看清单并勾选完成 / 取消完成</span>
        </div>
        <div className="list-scroll" id="vacListScroll">
          {!pending.length && !done.length ? (
            <div className="card" style={{ padding: 0 }}>
              <div className="empty">
                <span style={{ width: 130 }} aria-hidden="true">
                  <Mascot kind="rabbit" size={96} />
                </span>
                <span className="empty__title">还没有疫苗项目</span>
                <span style={{ fontSize: 13.5 }}>点右上角“添加疫苗”补一条接种计划。</span>
              </div>
            </div>
          ) : (
            <div className="vaccine-sections">
              {pending.length ? (
                <div>
                  <div className="sec-head" style={{ marginTop: 0 }}>
                    <h3 className="sec-title">
                      待接种 <span className="badge badge--b">{pending.length}</span>
                    </h3>
                    <span className="card-sub">按计划日期与今天的距离由近到远</span>
                  </div>
                  <div className="vaccine-list">{pending.map(row)}</div>
                </div>
              ) : (
                <p className="card-sub">所有疫苗都已完成啦。</p>
              )}
              {done.length ? (
                <div>
                  <div className="sec-head">
                    <h3 className="sec-title">
                      已完成 <span className="badge badge--m">{done.length}</span>
                    </h3>
                    <span className="card-sub">按完成日期倒序</span>
                  </div>
                  <div className="vaccine-list">{done.map(row)}</div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </>
    );
  };

  /* ---------- 页面：数据管理 ---------- */
  const renderData = () => {
    const effScope = exportScope === 'all' || !babiesList.some((b) => b.id === exportScope) ? 'all' : exportScope;
    const plan = exportPlan(effScope);
    const photoCount = records.filter((r) => r.photo).length + (babyDetail?.docs.length || 0) + (babyDetail?.avatarUrl ? 1 : 0);
    return (
      <>
        {pageHead('数据管理', '导出 = 数据迁移包（按 id 合并 / 覆盖）；备份 = 定时全量快照（每日 03:00 + 手动，保留最近 3 份）。导出包与备份包都可以在这里导入。')}
        <div className="cols-2">
          <section className="card action-card">
            <h3 className="sec-title">
              <Icon name="download" size="20px" />
              导出（数据迁移包）
            </h3>
            <p className="card-sub">用于把数据迁移或合并到另一台设备：可以导出全部宝宝，也可以只导出某一个宝宝的档案、记录、里程碑、疫苗与图片。导入时按 id 合并，可选跳过或覆盖已有。</p>
            <div className="field">
              <span className="field-label" id="exportScopeLbl">
                导出范围
              </span>
              <div className="chip-row od-cluster" role="radiogroup" aria-labelledby="exportScopeLbl" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="chip chip--touch" role="radio" id="expScopeAll" aria-pressed={effScope === 'all'} onClick={() => setExportScope('all')}>
                  全部宝宝（{babiesList.length} 位）
                </button>
                {babiesList.map((b) => (
                  <button key={b.id} type="button" className="chip chip--touch" role="radio" aria-pressed={effScope === b.id} onClick={() => setExportScope(b.id)}>
                    仅 {b.name}
                  </button>
                ))}
              </div>
            </div>
            <ul className="check-list">
              <li>
                <Icon name="check" size="16px" />
                <span>
                  <b>manifest.json</b>：格式版本、导出时间、范围、各表条数
                </span>
              </li>
              <li>
                <Icon name="check" size="16px" />
                <span>
                  <b>data.json</b>：宝宝档案、记录、里程碑、出牙、疫苗、重要资料（保留原 id）
                </span>
              </li>
              <li>
                <Icon name="check" size="16px" />
                <span>
                  <b>media/</b>：全部上传的照片原文件（不含 AI Key）
                </span>
              </li>
            </ul>
            <div className="backup-meta">
              <span>导出内容 · {plan.label}</span>
              <span>{plan.meta}</span>
            </div>
            <div className="progress" id="expProg" hidden={exportProg === null}>
              <div className="progress__bar" id="expBar" style={{ width: (exportProg ?? 0) + '%' }} />
            </div>
            <div className="card-sub" id="expState" role="status" aria-live="polite">
              {exportState}
            </div>
            <div>
              <button type="button" className="btn btn--mint" id="exportBtn" disabled={exporting} onClick={runExport}>
                {exporting ? (
                  <span className="spin" style={{ display: 'inline-flex' }}>
                    <Icon name="refresh" size="18px" />
                  </span>
                ) : (
                  <Icon name="download" size="18px" />
                )}
                {exporting ? '正在打包…' : effScope === 'all' ? '导出全部宝宝（zip）' : '导出 ' + plan.label + '（zip）'}
              </button>
            </div>
          </section>
          <section className="card action-card">
            <h3 className="sec-title">
              <Icon name="upload" size="20px" />
              导入（导出包 / 备份包）
            </h3>
            <div className="inline-note inline-note--blue">
              <span>
                <Icon name="cloud" size="16px" />
              </span>
              <span>
                两种 zip 都能导入：<b>导出迁移包</b>按 id 合并（不存在的新增，已存在按下面策略）；<b>全量备份包</b>整库覆盖恢复（等价于「恢复」，恢复前同样自动备份当前数据）。导入前都会自动做一次全量备份（占用 3 份保留名额）。
              </span>
            </div>
            <div className="field">
              <span className="field-label" id="conflictLbl">
                冲突策略（仅对导出迁移包生效，备份包始终整库恢复）
              </span>
              <div className="chip-row od-cluster" role="radiogroup" aria-labelledby="conflictLbl" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="chip chip--touch" role="radio" id="dgSkip" aria-pressed={importStrategy === 'skip'} onClick={() => setImportStrategy('skip')}>
                  跳过已有
                </button>
                <button type="button" className="chip chip--touch" role="radio" id="dgOver" aria-pressed={importStrategy === 'overwrite'} onClick={() => setImportStrategy('overwrite')}>
                  覆盖已有
                </button>
              </div>
            </div>
            <input
              ref={importFileRef}
              type="file"
              id="importFile"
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
                  setImportState(null);
                  setImportProg(null);
                }
              }}
            />
            <div className="backup-item">
              <span className="backup-item__ico tone-b">
                <Icon name="file" size="18px" />
              </span>
              <span className="backup-item__text">
                <span className="backup-item__name">{importFile ? importFile.name : '还没有选择数据包'}</span>
                <span className="backup-item__meta">
                  {importFile ? formatSize(importFile.size) + ' · 自动识别格式：导出迁移包 / 全量备份包' : '请选择由本应用“导出”生成的迁移包，或“全量备份”生成的备份包'}
                </span>
              </span>
              <button type="button" className="btn btn--sm" id="importPick" onClick={() => importFileRef.current?.click()}>
                {importFile ? '重新选择' : '选择 zip'}
              </button>
            </div>
            <p className="card-sub" style={{ margin: 0 }}>
              备份包文件名里带备份时间（如 <code>backup-2026-12-20_00-15-30.zip</code>），一般不需要手动挑选——也可以直接在上面的「备份列表」里点「恢复」。
            </p>
            <div className="progress" id="impProg" hidden={importProg === null}>
              <div className="progress__bar progress__bar--blue" id="impBar" style={{ width: (importProg ?? 0) + '%' }} />
            </div>
            <div className="card-sub" id="impState" role="status" aria-live="polite">
              {importState}
            </div>
            <div>
              <button
                type="button"
                className="btn btn--primary"
                id="importBtn"
                disabled={importing}
                onClick={() => {
                  if (!importFile) {
                    toast('请先选择要导入的 zip 文件', 'err');
                    importFileRef.current?.click();
                    return;
                  }
                  setConfirm({ kind: 'import' });
                }}
              >
                {importing ? (
                  <span className="spin" style={{ display: 'inline-flex' }}>
                    <Icon name="refresh" size="18px" />
                  </span>
                ) : (
                  <Icon name="upload" size="18px" />
                )}
                {importing ? '正在导入…' : '开始导入'}
              </button>
            </div>
          </section>
        </div>
        <section className="card action-card" id="backupSection">
          <div className="sec-head" style={{ margin: 0 }}>
            <h3 className="sec-title">
              <Icon name="cloud" size="20px" />
              全量备份
              <span className={'badge ' + (backups.length ? 'badge--m' : 'badge--y')}>{backups.length ? '正常' : '未备份'}</span>
            </h3>
            <div className="sec-head__right">
              <span className="card-sub">每日 03:00 自动 · 保留最近 3 份 · 更旧的自动清理</span>
              <button type="button" className="btn btn--primary btn--sm" id="backupNow" disabled={backupRunning || restoring} onClick={runBackup}>
                {backupRunning ? (
                  <span className="spin" style={{ display: 'inline-flex' }}>
                    <Icon name="refresh" size="16px" />
                  </span>
                ) : (
                  <Icon name="cloud" size="16px" />
                )}
                {backupRunning ? '正在备份…' : '立即备份'}
              </button>
            </div>
          </div>
          <p className="card-sub" style={{ margin: 0 }}>
            备份是整库全量快照：SQLite 数据库 + 全部上传图片 + manifest，文件名包含备份时间（<code>backup-年-月-日_时-分-秒.zip</code>）。可下载留存、从这里恢复，或删除；备份 zip 也可以直接在上方「导入」里选择并整库恢复。恢复前会自动把当前数据再备份一份。
          </p>
          <div className="backup-meta">
            <span>{backups.length ? `已保留 ${backups.length} / 3 份` : '保留最近 3 份'}</span>
            <span>{backups[0] ? `最近备份：${backups[0].name}（${backups[0].createdAt} · ${backups[0].note} · ${formatSize(backups[0].size)}）` : '还没有备份，点右上角「立即备份」生成第一份'}</span>
          </div>
          <div className="progress">
            <div className="progress__bar" style={{ width: backups.length ? Math.round((backups.length / 3) * 100) + '%' : '10%' }} />
          </div>
          {backups.length ? (
            <div className="backup-list" id="backupList">
              {backups.map((b, i) => (
                <div key={b.name} className="backup-item backup-item--full" data-backup={b.name}>
                  <span className="backup-item__ico">
                    <Icon name="cloud" size="18px" />
                  </span>
                  <span className="backup-item__text">
                    <span className="backup-item__name">
                      {b.name} {i === 0 ? <span className="badge badge--m">最新</span> : null}
                    </span>
                    <span className="backup-item__meta">
                      备份时间 {b.createdAt} · {b.note} · {formatSize(b.size)}
                    </span>
                  </span>
                  <span className="backup-item__actions">
                    <a className="btn btn--sm" href={'/api/backups/' + encodeURIComponent(b.name)} download>
                      <Icon name="download" size="15px" />
                      下载
                    </a>
                    <button type="button" className="btn btn--sm" disabled={restoring || backupRunning} onClick={() => setConfirm({ kind: 'restore', name: b.name })}>
                      <Icon name="refresh" size="15px" />
                      恢复
                    </button>
                    <button type="button" className="btn btn--sm btn--danger" disabled={restoring || backupRunning} onClick={() => setConfirm({ kind: 'delete-backup', name: b.name })}>
                      <Icon name="trash" size="15px" />
                      删除
                    </button>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="card-sub" style={{ margin: 0 }}>还没有备份。点「立即备份」生成第一份；之后每天 03:00 会自动备份，旧的自动清理。</p>
          )}
        </section>
        <div className="cols-3">
          <div className="card stat-tile">
            <span className="stat-tile__v od-num">
              {records.length} <small>条记录</small>
            </span>
            <span className="stat-tile__l">当前宝宝 · 其中 AI 帮记 {records.filter((r) => r.source === 'AI').length} 条</span>
          </div>
          <div className="card stat-tile">
            <span className="stat-tile__v od-num">
              {photoCount} <small>张照片</small>
            </span>
            <span className="stat-tile__l">当前宝宝 · 压缩后 ≤ 5 MB · 删除时一并清理文件</span>
          </div>
          <div className="card stat-tile">
            <span className="stat-tile__v od-num">
              {backups.length} <small>/ 3 份备份</small>
            </span>
            <span className="stat-tile__l">每日 03:00 自动 + 手动 · 上方列表可下载 / 恢复 / 删除</span>
          </div>
        </div>
      </>
    );
  };

  /* ---------- 页面：审计日志 ---------- */
  const renderAudit = () => {
    const opts = auditOptions(audit);
    const list = filterAudit(audit, auditFilters);
    const active = (Object.keys(EMPTY_AUDIT_FILTERS) as (keyof AuditFilters)[]).some((k) => auditFilters[k] !== EMPTY_AUDIT_FILTERS[k]);
    const setF = (k: keyof AuditFilters, v: string) => setAuditFilters((f) => ({ ...f, [k]: v }));
    const select = (id: string, label: string, key: keyof AuditFilters, allLabel: string, values: string[]) => (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <select className="select" id={id} value={auditFilters[key]} onChange={(e) => setF(key, e.target.value)}>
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
      <>
        {pageHead('审计日志', '只记录写操作（新增、编辑、删除、导入、导出、备份、恢复等）· 查看不记录')}
        <div className="card audit-filters" role="search" aria-label="审计日志筛选">
          {select('afDate', '日期', 'date', '全部日期', opts.dates)}
          {select('afDevice', '设备', 'device', '全部设备', opts.devices)}
          {select('afOp', '操作', 'op', '全部操作', opts.ops)}
          {select('afObject', '对象', 'object', '全部对象', opts.objects)}
          {select('afSource', '来源', 'source', '全部来源', opts.sources)}
          <div className="audit-filters__actions">
            <button type="button" className="btn btn--sm" id="auditReset" disabled={!active} onClick={() => setAuditFilters(EMPTY_AUDIT_FILTERS)}>
              <Icon name="refresh" size="15px" />
              重置筛选
            </button>
          </div>
        </div>
        <div className="filters">
          <span className="card-sub">
            当前 {list.length} 条{active ? '（共 ' + audit.length + ' 条）' : ''} · 可单选任一条件，也可多项同时筛选（取交集）
          </span>
        </div>
        <div className="list-scroll" id="auditListScroll">
          {list.length ? (
            <div className="card table-scroll" style={{ padding: '8px 12px 12px' }}>
              <table className="audit-table">
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>设备 ID / 设备名</th>
                    <th>IP</th>
                    <th>操作</th>
                    <th>对象</th>
                    <th>变更摘要</th>
                    <th>来源</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((a, i) => {
                    const cls = a.source === 'AI' ? 'badge--c' : a.source === '导入' ? 'badge--b' : a.source === '系统' ? 'badge--m' : 'badge--muted';
                    return (
                      <tr key={a.time + '-' + i}>
                        <td className="mono">{a.time}</td>
                        <td>
                          {a.device}
                          <br />
                          <span className="mono">{a.deviceId}</span>
                        </td>
                        <td className="mono">{a.ip}</td>
                        <td>
                          <b>{a.op}</b>
                        </td>
                        <td>{a.object}</td>
                        <td>{a.summary}</td>
                        <td>
                          <span className={'badge ' + cls}>{a.source}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="card" style={{ padding: 0 }}>
              <div className="empty">
                <span style={{ width: 160 }}>
                  <Art kind="note" />
                </span>
                <span className="empty__title">没有符合条件的操作日志</span>
                <span>放宽或重置筛选条件再试试。</span>
                {active ? (
                  <button type="button" className="btn btn--sm" onClick={() => setAuditFilters(EMPTY_AUDIT_FILTERS)}>
                    清空筛选条件
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </>
    );
  };

  /* ---------- 页面：设置 ---------- */
  const renderSettings = () => {
    if (!settings) return null;
    const latestBackup = backups[0];
    return (
      <>
        {pageHead('设置', '宝宝档案、设备命名、DeepSeek AI 能力与主题')}
        <div className="set-grid">
          <section className="card set-card">
            <h3>
              <Icon name="baby" size="20px" />
              宝宝管理
            </h3>
            <div id="setBabies">
              {babiesList.map((b) => {
                const on = b.id === babyDetail?.id;
                return (
                  <div key={b.id} className="backup-item" style={{ marginBottom: 8 }}>
                    <span className="baby-pick__avatar" style={{ width: 40, height: 40 }}>
                      {b.avatarUrl ? <img src={b.avatarUrl} alt="宝宝头像" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Mascot kind={b.avatarArt} size={36} />}
                    </span>
                    <span className="backup-item__text">
                      <span className="backup-item__name">
                        {b.name} {on ? <span className="badge badge--y">当前</span> : null}
                      </span>
                      <span className="backup-item__meta">
                        {b.ageText || '未填出生日期'} · 出生 {b.birthDate || '未填'} · 血型 {b.bloodType || '未知'}
                      </span>
                    </span>
                    {on ? null : (
                      <button type="button" className="btn btn--sm" onClick={() => switchBaby(b.id)}>
                        切换
                      </button>
                    )}
                    <button type="button" className="btn btn--sm btn--ghost" onClick={() => openProfile(b.id)}>
                      档案
                    </button>
                  </div>
                );
              })}
              {!babiesList.length ? <p className="card-sub">还没有宝宝档案，点下面“添加宝宝”开始。</p> : null}
            </div>
            <div>
              <button type="button" className="btn btn--mint btn--sm" id="addBaby" onClick={() => openProfile(null)}>
                <Icon name="plus" size="16px" />
                添加宝宝
              </button>
            </div>
          </section>
          <section className="card set-card">
            <h3>
              <Icon name="lock" size="20px" />
              设备命名与 AI
            </h3>
            <div className="field">
              <label htmlFor="setDevice">设备名称</label>
              <div className="input-group">
                <input
                  ref={deviceRef}
                  className="input"
                  id="setDevice"
                  maxLength={30}
                  placeholder="例如：客厅平板 / 书房电脑"
                  value={setDeviceInput}
                  onChange={(e) => setSetDeviceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveDevice();
                  }}
                />
                <button type="button" className="btn btn--sm" id="saveDevice" onClick={saveDevice}>
                  保存
                </button>
              </div>
              <span className="hint">用于这台设备写出的审计日志（当前：{settings.deviceName || '未命名设备'}）。每台设备各自保存，只影响自己。</span>
            </div>
            <AiKeyField
              settings={settings}
              inputId="setKey"
              toast={toast}
              onChanged={(s) => setState((prev) => (prev ? { ...prev, settings: s } : prev))}
            />
          </section>
          <section className="card set-card">
            <h3>
              <Icon name="sun" size="20px" />
              主题
            </h3>
            <div className="seg" role="radiogroup" aria-label="主题">
              {(['light', 'dark', 'system'] as const).map((p) => (
                <button key={p} type="button" className="seg__btn" role="radio" aria-checked={pref === p} onClick={() => setPref(p)}>
                  <Icon name={p === 'light' ? 'sun' : p === 'dark' ? 'moon' : 'monitor'} size="18px" />
                  {p === 'light' ? '白天' : p === 'dark' ? '黑夜' : '系统'}
                </button>
              ))}
            </div>
            <p className="card-sub">白天：奶油白纸张底；黑夜：深蓝灰底 + 暖色点缀，保留手绘描边和贴纸投影；系统：跟随设备外观。</p>
          </section>
          <section className="card set-card">
            <h3>
              <Icon name="cloud" size="20px" />
              数据与快捷入口
            </h3>
            <div className="backup-list">
              <button type="button" className="backup-item" id="setDataBtn" style={{ textAlign: 'left' }} onClick={() => goPage('data')}>
                <span className="backup-item__ico tone-b" style={{ background: 'var(--blue-soft)', color: 'var(--blue-ink)' }}>
                  <Icon name="file" size="18px" />
                </span>
                <span className="backup-item__text">
                  <span className="backup-item__name">数据管理（导出 / 导入 / 备份）</span>
                  <span className="backup-item__meta">
                    {latestBackup ? `最近备份 ${latestBackup.name} · 已保留 ${backups.length} / 3 份 · 可下载 / 恢复 / 删除` : '导出迁移包、导入迁移包或备份包、立即备份 · 每日 03:00 自动备份'}
                  </span>
                </span>
                <Icon name="chevron-right" size="18px" />
              </button>
              <button type="button" className="backup-item" style={{ textAlign: 'left' }} onClick={() => goPage('audit')}>
                <span className="backup-item__ico" style={{ background: 'var(--yellow-soft)', color: 'var(--yellow-ink)' }}>
                  <Icon name="history" size="18px" />
                </span>
                <span className="backup-item__text">
                  <span className="backup-item__name">审计日志</span>
                  <span className="backup-item__meta">只记录写操作 · 含设备、IP、来源，支持五条件联合筛选</span>
                </span>
                <Icon name="chevron-right" size="18px" />
              </button>
            </div>
          </section>
        </div>
      </>
    );
  };

  /* ---------- 页面：宝宝档案 ---------- */
  const renderProfile = () => {
    const target = profileTarget && profileTarget !== 'new' && babyDetail && babyDetail.id === profileTarget ? babyDetail : null;
    return (
      <BabyProfile
        key={target ? target.id : 'new'}
        mode="desktop"
        baby={target}
        today={today}
        toast={toast}
        onBack={closeProfile}
        onSaved={async (id, isNew) => {
          await refresh(id);
          if (isNew) {
            setProfileTarget(id);
          } else {
            await refresh(id);
          }
        }}
        onDeleted={async () => {
          setProfileTarget(null);
          await refresh(undefined);
          setPage('overview');
        }}
      />
    );
  };

  const submitVaccine = async (name: string, dose: string, month: number, note: string) => {
    if (vacDlg?.item) {
      await apiPatch('/api/vaccines/' + vacDlg.item.id, { name, dose, month, note });
      toast('已保存疫苗项', 'ok');
    } else {
      await apiPost('/api/vaccines', { babyId: babyDetail!.id, name, dose, month, note });
      toast('已添加疫苗「' + name + '」', 'ok');
    }
    setVacDlg(null);
    await refresh();
  };

  /* ---------- 确认对话框内容 ---------- */
  const confirmRec = confirm?.kind === 'delete-record' ? records.find((r) => r.id === confirm.id) : undefined;
  const confirmIsMs = !!confirmRec && confirmRec.type === 'milestone' && !!confirmRec.itemId;
  const confirmRecIsTooth = !!confirmRec && confirmRec.type === 'tooth';
  const confirmVac = confirm?.kind === 'delete-vaccine' ? (babyDetail?.vaccines || []).find((v) => v.id === confirm.id) : undefined;
  const confirmBackup = confirm?.kind === 'restore' || confirm?.kind === 'delete-backup' ? backups.find((b) => b.name === confirm.name) : undefined;
  let confirmTitle: ReactNode = '请确认';
  let confirmBody: ReactNode = null;
  let confirmFoot: ReactNode = null;
  if (confirm?.kind === 'delete-record' && confirmRec) {
    confirmTitle = '删除这条记录？';
    confirmBody = (
      <>
        <div className="card card--flat">
          <b>{confirmRec.title}</b>
          <p className="card-sub" style={{ marginTop: 4 }}>
            {confirmRec.date || today} {confirmRec.time} · {typeLabel(confirmRec.type)}
          </p>
        </div>
        <div className="inline-note">
          <span>
            <Icon name="alert" size="16px" />
          </span>
          <span>
            {confirmIsMs
              ? '这是固定里程碑项目的记录：删除后会同时把该项目恢复为“未记录”，之后可以重新记录。'
              : '删除后无法恢复；下一次备份之前，只能从旧备份找回。'}
            {confirmRec.photo ? '这条记录附带的照片文件会一起删除。' : ''}
            {confirmRecIsTooth ? '对应的牙位记录会同步移除并重新编号。' : ''}
            审计日志会记下这次删除。
          </span>
        </div>
      </>
    );
    confirmFoot = (
      <>
        <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>
          先不删
        </button>
        <button type="button" className="btn btn--danger" id="confirmDelBtn" onClick={() => confirmDeleteRecord(confirmRec.id)}>
          删除记录
        </button>
      </>
    );
  } else if (confirm?.kind === 'delete-vaccine' && confirmVac) {
    confirmTitle = '删除这个疫苗项目？';
    confirmBody = (
      <>
        <div className="card card--flat">
          <b>
            {confirmVac.name}
            {confirmVac.dose ? '（' + confirmVac.dose + '）' : ''}
          </b>
          <p className="card-sub" style={{ marginTop: 4 }}>
            {confirmVac.month === 0 ? '出生时' : confirmVac.month + ' 月龄'} · {confirmVac.done ? '已完成 ' + (confirmVac.doneDate || '') : '未完成'}
          </p>
        </div>
        <div className="inline-note">
          <span>
            <Icon name="alert" size="16px" />
          </span>
          <span>删除后手机端疫苗清单里也不再显示这一项，可以随时重新添加。审计日志会记下这次删除。</span>
        </div>
      </>
    );
    confirmFoot = (
      <>
        <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>
          先不删
        </button>
        <button type="button" className="btn btn--danger" id="confirmDelBtn" onClick={() => deleteVaccine(confirmVac.id)}>
          删除疫苗
        </button>
      </>
    );
  } else if (confirm?.kind === 'clear-ms') {
    const cm = catalog.find((x) => x.id === confirm.id);
    confirmTitle = '清除里程碑记录？';
    confirmBody = (
      <>
        <div className="card card--flat">
          <b>{cm?.title || '里程碑'}</b>
          <p className="card-sub" style={{ marginTop: 4 }}>
            {cm?.date || ''} {cm?.time || ''} · 已记录
          </p>
        </div>
        <div className="inline-note">
          <span>
            <Icon name="alert" size="16px" />
          </span>
          <span>固定项目卡片会保留，并恢复为“未记录”；已填写的照片、日期 / 时间与备注会被清空，时间线里的对应记录也会删除，照片文件一并清理。之后可以重新记录这个里程碑。</span>
        </div>
      </>
    );
    confirmFoot = (
      <>
        <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>
          取消
        </button>
        <button type="button" className="btn btn--danger" id="confirmClearMsBtn" onClick={() => void clearMilestoneRecord(confirm.id)}>
          确认清除
        </button>
      </>
    );
  } else if (confirm?.kind === 'restore' && confirmBackup) {
    confirmTitle = '从这个备份恢复？';
    confirmBody = (
      <>
        <div className="backup-item">
          <span className="backup-item__ico">
            <Icon name="cloud" size="18px" />
          </span>
          <span className="backup-item__text">
            <span className="backup-item__name">{confirmBackup.name}</span>
            <span className="backup-item__meta">
              {confirmBackup.createdAt} · {confirmBackup.note} · {formatSize(confirmBackup.size)}
            </span>
          </span>
        </div>
        <div className="inline-note">
          <span>
            <Icon name="alert" size="16px" />
          </span>
          <span>
            恢复会用这份备份里的数据库与全部图片<strong>全量替换</strong>当前数据。恢复前会自动把当前数据快照备份一份（占用 3 份保留名额），万一恢复错了还能再切回来。
          </span>
        </div>
      </>
    );
    confirmFoot = (
      <>
        <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>
          取消
        </button>
        <button type="button" className="btn btn--primary" id="cfConfirm" disabled={restoring} onClick={() => doRestore(confirmBackup.name)}>
          {restoring ? '正在恢复…' : '确认恢复'}
        </button>
      </>
    );
  } else if (confirm?.kind === 'delete-backup') {
    const bname = confirm.name;
    confirmTitle = '删除这份备份？';
    confirmBody = (
      <>
        {confirmBackup ? (
          <div className="backup-item">
            <span className="backup-item__ico">
              <Icon name="cloud" size="18px" />
            </span>
            <span className="backup-item__text">
              <span className="backup-item__name">{confirmBackup.name}</span>
              <span className="backup-item__meta">
                备份时间 {confirmBackup.createdAt} · {confirmBackup.note} · {formatSize(confirmBackup.size)}
              </span>
            </span>
          </div>
        ) : null}
        <div className="inline-note">
          <span>
            <Icon name="alert" size="16px" />
          </span>
          <span>删除后这份备份 zip 与元数据会从磁盘移除，无法再下载或恢复（不影响当前正在使用的数据；之后每天 03:00 仍会自动备份）。</span>
        </div>
      </>
    );
    confirmFoot = (
      <>
        <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>
          取消
        </button>
        <button type="button" className="btn btn--danger" id="cfConfirm" onClick={() => deleteBackup(bname)}>
          <Icon name="trash" size="17px" />
          确认删除
        </button>
      </>
    );
  } else if (confirm?.kind === 'import') {
    confirmTitle = '确认导入这份数据？';
    confirmBody = (
      <>
        <div className="backup-item">
          <span className="backup-item__ico tone-b">
            <Icon name="file" size="18px" />
          </span>
          <span className="backup-item__text">
            <span className="backup-item__name">{importFile?.name || '数据包'}</span>
            <span className="backup-item__meta">{importFile ? formatSize(importFile.size) + ' · 服务器会自动识别：导出迁移包按 id 合并，全量备份包整库恢复' : ''}</span>
          </span>
        </div>
        <div className="inline-note inline-note--blue">
          <span>
            <Icon name="cloud" size="16px" />
          </span>
          <span>
            <b>导入前会自动备份当前数据</b>，如果导入出错可以恢复。若选择的是上传的<b>全量备份包</b>，会整库覆盖恢复，下面的冲突策略不生效。
          </span>
        </div>
        <div className="field">
          <span className="field-label" id="cfLbl">
            包里已有同 id 的数据时怎么处理？
          </span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="radiogroup" aria-labelledby="cfLbl">
            <button type="button" className="chip chip--touch" role="radio" id="cfSkip" aria-pressed={importStrategy === 'skip'} onClick={() => setImportStrategy('skip')}>
              跳过已有（保留本机）
            </button>
            <button type="button" className="chip chip--touch" role="radio" id="cfOver" aria-pressed={importStrategy === 'overwrite'} onClick={() => setImportStrategy('overwrite')}>
              覆盖已有（用导入包）
            </button>
          </div>
        </div>
        <p className="card-sub" id="cfHint">
          {importStrategy === 'skip'
            ? '本机没有的 id 会新增；本机已有同 id 的数据保持不变，对应图片文件也保留本机的。'
            : '本机没有的 id 会新增；本机已有同 id 的数据与图片会被导入包里的版本覆盖（不可撤销，除非恢复自动备份）。'}
        </p>
      </>
    );
    confirmFoot = (
      <>
        <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>
          取消
        </button>
        <button
          type="button"
          className="btn btn--primary"
          id="cfConfirm"
          onClick={() => {
            setConfirm(null);
            startImport();
          }}
        >
          <Icon name="upload" size="18px" />
          确认导入
        </button>
      </>
    );
  }

  const msRecItem = msRec ? catalog.find((x) => x.id === msRec.itemId) || null : null;
  const msDetailItem = msDetailId ? catalog.find((x) => x.id === msDetailId) || null : null;
  const detailRec = detailId ? records.find((r) => r.id === detailId) || null : null;
  let shareInfo: ShareCardInfo | null = null;
  if (shareDlg?.kind === 'milestone') {
    const m = catalog.find((x) => x.id === shareDlg.id);
    if (m) shareInfo = { title: m.title, note: m.note, date: m.date, time: m.time, photo: m.photo || null, media: m.media || null, type: 'milestone' };
  } else if (shareDlg?.kind === 'record') {
    const r = records.find((x) => x.id === shareDlg.id);
    if (r) shareInfo = { title: r.title, note: r.detail, date: r.date || today, time: r.time, photo: r.photo || null, media: r.media || null, type: r.type };
  }

  /* ---------- 首次加载 ---------- */
  if (!state) {
    return (
      <div className="layout">
        <aside className="side" aria-label="桌面端导航">
          <div className="brand">
            <span aria-hidden="true">
              <Mascot kind="bear" size={46} />
            </span>
            <div className="brand__text">
              <div className="brand__name">宝宝成长记</div>
              <div className="brand__sub">家庭 NAS · 工作台</div>
            </div>
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <h1>宝宝成长记</h1>
          </header>
          <main className="content">
            <div className="card" style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
              {bootErr ? (
                <>
                  <b>加载失败：{bootErr}</b>
                  <div>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => {
                        setBootErr('');
                        refresh();
                      }}
                    >
                      重试
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="skeleton" style={{ height: 22, width: '40%' }} />
                  <div className="skeleton" style={{ height: 110 }} />
                  <span className="card-sub">正在加载数据…</span>
                </>
              )}
            </div>
          </main>
        </div>
      </div>
    );
  }

  const isListPage = page === 'timeline' || page === 'milestones' || page === 'vaccines' || page === 'stats' || page === 'audit';
  let content: ReactNode = null;
  if (page === 'overview') content = renderOverview();
  else if (page === 'timeline') content = renderTimeline();
  else if (page === 'stats') content = renderStats();
  else if (page === 'milestones') content = renderMilestones();
  else if (page === 'vaccines') content = renderVaccines();
  else if (page === 'data') content = renderData();
  else if (page === 'audit') content = renderAudit();
  else if (page === 'settings') content = renderSettings();
  else content = renderProfile();

  const titleText = page === 'profile' ? (profileTarget === 'new' ? '添加宝宝' : '宝宝档案') : PAGE_TITLES[page];

  return (
    <>
      <div className="layout">
        <aside className="side" aria-label="桌面端导航">
          <div className="brand">
            <span aria-hidden="true">
              <Mascot kind="bear" size={46} />
            </span>
            <div className="brand__text">
              <div className="brand__name">宝宝成长记</div>
              <div className="brand__sub">家庭 NAS · 工作台</div>
            </div>
          </div>
          <div className="side__label">日常记录</div>
          {NAV_MAIN.map((n) => (
            <button key={n.key} type="button" className="nav-item" data-page={n.key} aria-current={page === n.key ? 'page' : undefined} onClick={() => goPage(n.key)}>
              <Icon name={n.icon} size="20px" />
              <span>{n.label}</span>
            </button>
          ))}
          <div className="side__label">系统</div>
          {NAV_SYS.map((n) => (
            <button key={n.key} type="button" className="nav-item" data-page={n.key} aria-current={page === n.key ? 'page' : undefined} onClick={() => goPage(n.key)}>
              <Icon name={n.icon} size="20px" />
              <span>{n.label}</span>
            </button>
          ))}
          <div className="side__foot">
            <b>
              <Icon name="lock" size="14px" />
              内网信任网络
            </b>
            <span>无需登录 / 注册 / 权限管理</span>
            <span id="sideBackup">{backups[0] ? '备份正常 · ' + backups.length + ' / 3 份' : '还没有备份'}</span>
          </div>
        </aside>

        <div
          className={'main' + (isListPage ? ' main--fixed' : '')}
          onWheel={(e) => {
            /* 列表页只有一个滚动区（.list-scroll）：鼠标在页头 / 工具条 / 右侧空白处滚轮时也转交给列表，避免“滚不动” */
            if (!isListPage) return;
            const target = e.target as HTMLElement;
            if (target.closest && target.closest('.list-scroll')) return;
            const sc = e.currentTarget.querySelector('.list-scroll') as HTMLElement | null;
            if (sc && sc.scrollHeight > sc.clientHeight) sc.scrollTop += e.deltaY;
          }}
        >
          <header className="topbar">
            <h1 id="pageTitle">{titleText}</h1>
            <div className="topbar__tools">
              {babyDetail ? (
                <button type="button" className="baby-pick" id="babyPick" aria-label="切换宝宝" onClick={cycleBaby}>
                  <span className="baby-pick__avatar" id="babyPickAvatar">
                    {babyDetail.avatarUrl ? <img src={babyDetail.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Mascot kind={babyDetail.avatarArt} size={28} />}
                  </span>
                  <span id="babyPickName">{babyDetail.name}</span>
                  <Icon name="chevron-down" size="16px" />
                </button>
              ) : null}
              <ThemeSeg />
            </div>
          </header>
          <main className={'content' + (isListPage ? ' content--list' : '')} id="content" aria-live="polite">
            {content}
          </main>
        </div>
      </div>

      <ToastRegion toasts={toasts} regionId="toastRegion" fixed />

      {recDlg ? (
        <RecordDialog
          key={recDlg.key}
          request={recDlg}
          open
          baby={baby}
          onClose={() => setRecDlg(null)}
          onSave={saveRecordDialog}
          onToothDone={async () => {
            setRecDlg(null);
            const s = await refresh();
            const b = s?.baby;
            const cnt = b ? b.teethRecords.reduce((sum, r) => sum + r.idx.length, 0) : 0;
            toast('出牙记录已更新：' + (b?.name || baby.name) + ' 已长 ' + cnt + '/20 颗', 'ok');
          }}
          onToothAdd={addTeeth}
          onToothDelete={deleteTooth}
          onToothDate={changeToothDate}
          onOpenMilestonePicker={() => {
            setRecDlg(null);
            openMsPickerDialog();
          }}
          toast={toast}
        />
      ) : null}

      <MsPickDialog
        open={msPickOpen}
        catalog={catalog}
        onClose={() => setMsPickOpen(false)}
        onPick={(id) => {
          setMsPickOpen(false);
          openMsRecordDialog(id);
        }}
      />

      {msRec && msRecItem ? (
        <MsRecordDialog key={msRec.key} open item={msRecItem} onClose={() => setMsRec(null)} onSave={saveMsRecord} toast={toast} />
      ) : (
        <MsRecordDialog open={false} item={null} onClose={() => setMsRec(null)} onSave={saveMsRecord} toast={toast} />
      )}

      <MsManageDialog
        open={msManageOpen}
        catalog={catalog}
        onClose={() => setMsManageOpen(false)}
        onAdd={addMsItem}
        onEdit={editMsItem}
        onDelete={deleteMsItem}
        toast={toast}
      />

      {vacDlg ? (
        <VaccineDialog key={vacDlg.key} open item={vacDlg.item} onClose={() => setVacDlg(null)} onSubmit={submitVaccine} />
      ) : null}

      <MsDetailDialog
        open={!!msDetailItem}
        item={msDetailItem}
        babyName={baby.name}
        onClose={() => setMsDetailId(null)}
        onShare={openShareForMilestone}
        onSaved={async () => {
          await refresh();
        }}
        toast={toast}
      />

      <RecordDetailDialog
        open={!!detailRec}
        rec={detailRec}
        babyName={baby.name}
        onClose={() => setDetailId(null)}
        onEdit={(id) => {
          setDetailId(null);
          openRecordDialog(id);
        }}
        onDelete={(id) => {
          setDetailId(null);
          askDelete(id);
        }}
        onShare={openShareForRecord}
      />

      <ShareCardDialog open={!!shareInfo} card={shareInfo} babyName={baby.name} onClose={() => setShareDlg(null)} toast={toast} />

      <Dialog
        id="confirmDialog"
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirmTitle}
        titleId="confirmTitle"
        bodyId="confirmBody"
        footerId="confirmFoot"
        footer={confirmFoot}
      >
        {confirmBody}
      </Dialog>
    </>
  );
}

/* ============================================================
   添加 / 编辑疫苗项目（桌面端弹窗）
   ============================================================ */

function VaccineDialog({
  open,
  item,
  onClose,
  onSubmit,
}: {
  open: boolean;
  item: VaccineItem | null;
  onClose: () => void;
  onSubmit: (name: string, dose: string, month: number, note: string) => Promise<void>;
}) {
  const [name, setName] = useState(item?.name || '');
  const [dose, setDose] = useState(item?.dose || '');
  const [month, setMonth] = useState(item ? String(item.month) : '');
  const [note, setNote] = useState(item?.note || '');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const monthRef = useRef<HTMLInputElement>(null);

  const submit = async () => {
    if (saving) return;
    const e: Record<string, string> = {};
    const nm = name.trim();
    if (!nm) e.name = '请填写疫苗名称';
    const mRaw = month.trim();
    const m = /^\d+$/.test(mRaw) ? parseInt(mRaw, 10) : NaN;
    if (!(m >= 0 && m <= 216)) e.month = '请填写 0–216 的整数（0 表示出生时）';
    setErrs(e);
    if (e.name) {
      nameRef.current?.focus();
      return;
    }
    if (e.month) {
      monthRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit(nm, dose.trim(), m, note.trim());
    } catch (err) {
      setSaving(false);
      setErrs({ submit: errMsg(err) });
    }
  };

  return (
    <Dialog
      id="vaccineDialog"
      open={open}
      onClose={onClose}
      title={item ? '编辑疫苗项目' : '添加疫苗项目'}
      titleId="vaccineTitle"
      width="min(540px, calc(100% - 32px))"
      bodyId="vaccineBody"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn--primary" id="vaccineSave" disabled={saving} onClick={submit}>
            {saving ? '保存中…' : item ? '保存修改' : '添加'}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="vacName">
          疫苗名称 <span aria-hidden="true">*</span>
        </label>
        <input
          ref={nameRef}
          className="input"
          id="vacName"
          type="text"
          maxLength={40}
          placeholder="例如：13 价肺炎球菌结合疫苗"
          value={name}
          aria-invalid={errs.name ? 'true' : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {errs.name ? (
          <span className="error-text">
            <Icon name="alert" size="14px" />
            <span>{errs.name}</span>
          </span>
        ) : null}
      </div>
      <div className="rec-cols">
        <div className="field">
          <label htmlFor="vacDose">剂次（可选）</label>
          <input className="input" id="vacDose" type="text" maxLength={30} placeholder="例如：第 1 剂" value={dose} onChange={(e) => setDose(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="vacMonth">
            建议接种月龄 <span aria-hidden="true">*</span>
          </label>
          <div className="input-group">
            <input
              ref={monthRef}
              className="input"
              id="vacMonth"
              type="number"
              inputMode="numeric"
              min={0}
              max={216}
              step={1}
              placeholder="例如 6"
              value={month}
              aria-invalid={errs.month ? 'true' : undefined}
              onChange={(e) => setMonth(e.target.value)}
            />
            <span className="input-affix">月龄</span>
          </div>
          {errs.month ? (
            <span className="error-text">
              <Icon name="alert" size="14px" />
              <span>{errs.month}</span>
            </span>
          ) : null}
        </div>
      </div>
      <div className="inline-note">
        <span>
          <Icon name="info" size="16px" />
        </span>
        <span>填 0 表示出生时（如乙肝第 1 剂、卡介苗）。计划接种日期 = 宝宝出生日期 + 月龄，用来排序和提醒“已逾期”。</span>
      </div>
      <div className="field">
        <label htmlFor="vacNote">备注（可选）</label>
        <input className="input" id="vacNote" type="text" maxLength={100} placeholder="例如：自费、社区卫生服务中心接种" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {errs.submit ? (
        <span className="error-text">
          <Icon name="alert" size="14px" />
          <span>{errs.submit}</span>
        </span>
      ) : null}
    </Dialog>
  );
}
