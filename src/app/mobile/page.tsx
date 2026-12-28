'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import './mobile.css';
import { Art, Icon, Mascot } from '@/components/Icon';
import { ToastRegion, useToasts } from '@/components/Toasts';
import dynamic from 'next/dynamic';
import { useTheme, type ThemePref } from '@/components/ThemeProvider';
import { THEME_ICON, THEME_LABEL } from '@/components/ThemeSeg';
import type { FormRequest, MobileSaveRec } from '@/components/mobile/FormLayer';
import type { AiDraft } from '@/components/mobile/AiLayer';
import type { ShareCardData } from '@/components/mobile/Layers';
import { DatePickButton } from '@/components/DatePickButton';
import { PillSelect } from '@/components/PillSelect';
import { WidgetTools } from '@/components/WidgetTools';
import { ToothPanel } from '@/components/ToothPanel';
import type { MobileBaby } from '@/components/mobile/types';

/* 按需加载：统计图表、AI / 表单 / 分享 / 导入导出 / 审计 / 档案等全屏层只在用到时才下载并渲染 */
const MobileLineChart = dynamic(() => import('@/components/Charts').then((m) => m.MobileLineChart), { ssr: false });
const MobileBarChart = dynamic(() => import('@/components/Charts').then((m) => m.MobileBarChart), { ssr: false });
const SleepRhythmChart = dynamic(() => import('@/components/Charts').then((m) => m.SleepRhythmChart), { ssr: false });
const AiKeyField = dynamic(() => import('@/components/AiKeyField').then((m) => m.AiKeyField), { ssr: false });
const BabyProfile = dynamic(() => import('@/components/BabyProfile').then((m) => m.BabyProfile), { ssr: false });
const VaccineBrief = dynamic(() => import('@/components/VaccineBrief').then((m) => m.VaccineBrief), { ssr: false });
const FormLayer = dynamic(() => import('@/components/mobile/FormLayer').then((m) => m.FormLayer), { ssr: false });
const AiLayer = dynamic(() => import('@/components/mobile/AiLayer').then((m) => m.AiLayer), { ssr: false });
const AuditLayer = dynamic(() => import('@/components/mobile/Layers').then((m) => m.AuditLayer), { ssr: false });
const DataLayer = dynamic(() => import('@/components/mobile/Layers').then((m) => m.DataLayer), { ssr: false });
const MsManageLayer = dynamic(() => import('@/components/mobile/Layers').then((m) => m.MsManageLayer), { ssr: false });
const RecordDetailLayer = dynamic(() => import('@/components/mobile/Layers').then((m) => m.RecordDetailLayer), { ssr: false });
const ShareLayer = dynamic(() => import('@/components/mobile/Layers').then((m) => m.ShareLayer), { ssr: false });
import { apiDelete, apiGet, apiPatch, apiPost, errMsg } from '@/lib/client-api';
import { uploadCroppedPhotoPair } from '@/lib/upload-client';
import { usePhotoCrop } from '@/lib/usePhotoCrop';
import { chartRange, computeBabyStats } from '@/lib/stats-client';
import type { ApiSettings, ApiState } from '@/lib/api-types';
import { TODAY, TYPES, TYPE_KEYS, addMonths, dateCN, nowTime, sortVaccines, vaccineMonthLabel, weekdayCN, type AuditEntry, type Rec, type RecType, type ToastKind, type VaccineItem } from '@/lib/data';
import { dateLabelYMD, groupByDate, selectTimelineMobile } from '@/lib/timeline';
import { useIncrementalLimit } from '@/lib/useIncrementalLimit';
import { useWidgetOrder } from '@/lib/useWidgetOrder';

type Screen = 'today' | 'milestones' | 'vaccines' | 'stats' | 'settings';

/* 底栏顺序：记录、里程碑、[+]、疫苗、统计（设置入口移到页面右上角齿轮按钮） */
const TABS: { key: Screen; icon: string; label: string }[] = [
  { key: 'today', icon: 'today', label: '记录' },
  { key: 'milestones', icon: 'milestone', label: '里程碑' },
];
const TABS_RIGHT: { key: Screen; icon: string; label: string }[] = [
  { key: 'vaccines', icon: 'vaccine', label: '疫苗' },
  { key: 'stats', icon: 'stats', label: '统计' },
];

type StatWidgetId = 'vaccine' | 'height' | 'weight' | 'sleep' | 'feed' | 'diaper' | 'teeth' | 'milestone';
const STAT_WIDGETS: { id: StatWidgetId; name: string }[] = [
  { id: 'vaccine', name: '疫苗接种情况' },
  { id: 'height', name: '身高曲线' },
  { id: 'weight', name: '体重曲线' },
  { id: 'sleep', name: '睡眠作息' },
  { id: 'feed', name: '喂养次数' },
  { id: 'diaper', name: '排便次数' },
  { id: 'teeth', name: '牙齿成长' },
  { id: 'milestone', name: '里程碑' },
];
const STAT_WIDGET_DEFAULT = STAT_WIDGETS.map((w) => w.id);

function emptyBaby(today: string): MobileBaby {
  return {
    id: '',
    name: '',
    age: '',
    meta: '',
    weight: '—',
    height: '—',
    art: 'bear',
    teeth: 0,
    teethRecords: [],
    catalog: [],
    birthDate: '',
    bloodType: '',
    gender: '',
    avatarUrl: null,
    vaccines: [],
    today,
  };
}

export default function MobilePage() {
  const { pref, resolved, setPref } = useTheme();
  const { toasts, toast } = useToasts(2400);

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
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const backups = useMemo(() => state?.backups || [], [state]);
  const settings: ApiSettings | null = state?.settings || null;
  const today = state?.today || TODAY;
  const hasBaby = !!babyDetail;

  const baby: MobileBaby = useMemo(() => {
    if (!babyDetail) return emptyBaby(today);
    let weight: number | null = null;
    let height: number | null = null;
    for (const r of records) {
      if (r.type !== 'growth') continue;
      if (r.weight != null) weight = r.weight;
      if (r.height != null) height = r.height;
    }
    return {
      id: babyDetail.id,
      name: babyDetail.name,
      age: babyDetail.ageText || '未填出生日期',
      meta: '共 ' + records.length + ' 条记录',
      weight: weight != null ? weight.toFixed(1) : '—',
      height: height != null ? height.toFixed(1) : '—',
      art: babyDetail.avatarArt,
      teeth: babyDetail.teethRecords.reduce((s, r) => s + r.idx.length, 0),
      teethRecords: babyDetail.teethRecords,
      catalog: babyDetail.catalog,
      birthDate: babyDetail.birthDate || '',
      bloodType: babyDetail.bloodType || '',
      gender: babyDetail.gender || '',
      avatarUrl: babyDetail.avatarUrl || null,
      vaccines: babyDetail.vaccines || [],
      today,
    };
  }, [babyDetail, records, today]);

  /* ---------- 界面状态 ---------- */
  const [screen, setScreen] = useState<Screen>('today');
  const [msFilter, setMsFilter] = useState<'all' | 'done' | 'todo'>('all');
  const [deviceNameInput, setDeviceNameInput] = useState('');
  const deviceInitRef = useRef(false);
  useEffect(() => {
    if (settings && !deviceInitRef.current) {
      deviceInitRef.current = true;
      setDeviceNameInput(settings.deviceName);
    }
  }, [settings]);

  /* 记录页：默认显示全部数据；查找工具做日期与分类查询；排序默认时间倒序 */
  const [tlDate, setTlDate] = useState('');
  const [tlType, setTlType] = useState<'' | RecType>('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [vacBusyId, setVacBusyId] = useState<string | null>(null);
  /* 时间线向下滚动后显示「回到顶部」悬浮按钮 */
  const [showTop, setShowTop] = useState(false);
  const statOrder = useWidgetOrder<StatWidgetId>(
    'bg_stats_order_mobile_v1',
    STAT_WIDGET_DEFAULT,
    settings?.statsOrder?.mobile,
    (order) => {
      apiPatch('/api/settings', { widgetOrder: { scope: 'mobile', order } }).catch(() => {
        /* 网络失败时至少保留本机 localStorage 顺序 */
      });
    },
    { teeth: 'milestone' },
  );

  const [backupRunning, setBackupRunning] = useState(false);
  const [statsRefreshing, setStatsRefreshing] = useState(false);
  const statsTimer = useRef<number | null>(null);
  /* 真机模式：手机上全屏铺满（不画手机壳/假状态栏）；桌面打开仍是手机壳预览。?frame=0/1 可强制 */
  const [deviceMode, setDeviceMode] = useState(false);
  useEffect(() => {
    const ua = navigator.userAgent || '';
    const mobileUa = /Android|iPhone|iPod|Mobile|HarmonyOS|Windows Phone/i.test(ua) || (/iPad|Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const coarse = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
    const frame = new URLSearchParams(window.location.search).get('frame');
    setDeviceMode(frame === '1' ? false : frame === '0' ? true : mobileUa || coarse);
  }, []);

  /* 弹层栈：成员 = 已打开；顺序 = 打开顺序（Escape 关闭最上层） */
  const [stack, setStack] = useState<string[]>([]);
  const stackRef = useRef<string[]>([]);
  stackRef.current = stack;

  const [formReq, setFormReq] = useState<FormRequest | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiText, setAiText] = useState('');
  const [currentMsId, setCurrentMsId] = useState<string | null>(null);
  const [msEditing, setMsEditing] = useState(false);
  const [msSaving, setMsSaving] = useState(false);
  const [msClearId, setMsClearId] = useState<string | null>(null);
  const [msClearing, setMsClearing] = useState(false);
  const [msEdit, setMsEdit] = useState<{
    date: string;
    note: string;
    photoUrl: string | null;
    photoId: string | null;
    originalPhotoUrl: string | null;
    originalPhotoId: string | null;
    art: string | null;
    uploadText: string | null;
  }>({ date: '', note: '', photoUrl: null, photoId: null, originalPhotoUrl: null, originalPhotoId: null, art: null, uploadText: null });
  const msPhotoFileRef = useRef<HTMLInputElement>(null);
  const [detailRecId, setDetailRecId] = useState<string | null>(null);
  const [shareReq, setShareReq] = useState<{ kind: 'milestone' | 'record'; id: string } | null>(null);
  const [profileTarget, setProfileTarget] = useState<string>('new');

  const dialogSeq = useRef(0);
  const contentRef = useRef<HTMLElement>(null);
  const deviceInputRef = useRef<HTMLInputElement>(null);
  const tlList = useMemo(() => selectTimelineMobile(records, tlDate, tlType, sortOrder, today), [records, tlDate, tlType, sortOrder, today]);
  const tlKey = (babyDetail?.id || '') + '|' + tlDate + '|' + tlType + '|' + sortOrder;
  const tlInc = useIncrementalLimit(tlKey, tlList.length, 30, contentRef, screen === 'today' && hasBaby);

  useEffect(() => {
    return () => {
      if (statsTimer.current !== null) window.clearTimeout(statsTimer.current);
    };
  }, []);

  const typeLabel = (t: string) => TYPES[t as keyof typeof TYPES] || TYPES.note;
  const catalog = baby.catalog;

  /* ---------- 弹层工具 ---------- */
  const isOpen = (id: string) => stack.indexOf(id) !== -1;
  /* 审计日志按需加载：打开审计层时才请求 /api/audit */
  const openAudit = () => {
    openLayer('auditLayer');
    apiGet<{ audit: AuditEntry[] }>('/api/audit')
      .then((r) => setAudit(Array.isArray(r.audit) ? r.audit : []))
      .catch(() => {
        /* 忽略：下次打开重试 */
      });
  };
  /* 后打开的弹层永远盖在先打开的上面（例如从记录详情里点分享，分享卡片必须浮在详情之上） */
  const layerStyle = (id: string): CSSProperties => ({ '--layer-z': 45 + Math.max(0, stack.indexOf(id)) } as CSSProperties);

  const openLayer = (id: string) => {
    setStack((s) => [...s.filter((x) => x !== id), id]);
    window.setTimeout(() => {
      const el = document.getElementById(id);
      const first = el ? (el.querySelector('button, input, textarea, select, [tabindex]') as HTMLElement | null) : null;
      if (first) {
        try {
          first.focus({ preventScroll: true });
        } catch {
          first.focus();
        }
      }
    }, 60);
  };

  const closeLayer = (id: string) => {
    if (stackRef.current.indexOf(id) === -1) return;
    const back = stackRef.current.filter((x) => x !== id).pop();
    setStack((s) => s.filter((x) => x !== id));
    if (id === 'formLayer') setFormReq(null);
    if (id === 'aiLayer') setAiOpen(false);
    if (id === 'detailLayer') {
      setCurrentMsId(null);
      setMsEditing(false);
      setMsSaving(false);
    }
    if (id === 'recordLayer') setDetailRecId(null);
    if (id === 'shareLayer') setShareReq(null);
    if (id === 'babyProfileLayer') setProfileTarget('new');
    window.setTimeout(() => {
      if (back) {
        const f = document.getElementById(back)?.querySelector('button') as HTMLElement | null;
        if (f) f.focus({ preventScroll: true });
      } else {
        const tab = (document.querySelector('.tab[aria-current="page"]') || document.getElementById('tabPlus')) as HTMLElement | null;
        if (tab) tab.focus({ preventScroll: true });
      }
    }, 0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const s = stackRef.current;
        if (s.length) closeLayer(s[s.length - 1]);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const backdropClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) closeLayer(e.currentTarget.id);
  };

  /* ---------- 页面切换 ---------- */
  const showScreen = (name: Screen) => {
    setScreen(name);
    if (contentRef.current) contentRef.current.scrollTop = 0;
  };

  /* ---------- 宝宝切换 / 档案 ---------- */
  const switchBaby = async (id: string) => {
    const s = await refresh(id);
    closeLayer('babySheet');
    if (s && s.baby) toast('已切换到 ' + s.baby.name, 'info');
  };

  const openProfile = async (target: 'new' | string) => {
    if (target !== 'new' && target !== babyDetail?.id) {
      await refresh(target);
    }
    setProfileTarget(target);
    openLayer('babyProfileLayer');
  };

  /* ---------- 记录 ---------- */
  const openForm = (rawType: string, prefill?: string | null, itemId?: string | null) => {
    const t = (rawType === 'media' ? 'note' : rawType) as FormRequest['type'];
    if (!hasBaby) {
      openProfile('new');
      return;
    }
    if (t === 'milestone') {
      const it = itemId ? catalog.find((x) => x.id === itemId) : null;
      if (!it) {
        openMsPicker();
        return;
      }
      if (it.recorded) {
        toast('「' + it.title + '」已经记录过了，不能重复添加', 'err');
        return;
      }
    }
    setFormReq({ key: ++dialogSeq.current, type: t, itemId: itemId || null, prefill: prefill || null });
    openLayer('formLayer');
  };

  const afterFormClose = () => {
    if (screen !== 'today') showScreen('today');
  };

  const onFormSaved = async (rec: MobileSaveRec) => {
    const date = rec.date || today;
    try {
      if (rec.type === 'milestone' && rec.itemId) {
        await apiPost('/api/milestones/' + rec.itemId + '/record', {
          date: rec.date || date,
          note: rec.detail,
          art: rec.art,
          photoMediaId: rec.photoMediaId,
          photoOriginalMediaId: rec.photoOriginalMediaId || null,
        });
        closeLayer('formLayer');
        await refresh();
        afterFormClose();
        toast('「' + rec.title + '」已记录，不会重复添加', 'ok');
      } else {
        await apiPost('/api/records', {
          babyId: baby.id,
          date,
          type: rec.type,
          time: rec.time,
          title: rec.title,
          detail: rec.detail,
          art: rec.art,
          photoMediaId: rec.photoMediaId,
          photoOriginalMediaId: rec.photoOriginalMediaId || null,
          height: rec.height,
          weight: rec.weight,
          sleep: rec.sleep,
        });
        closeLayer('formLayer');
        await refresh();
        afterFormClose();
        toast(date === today ? '已保存到今天的记录' : '已保存到 ' + date + ' 的记录', 'ok');
      }
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const onToothDone = async () => {
    closeLayer('formLayer');
    afterFormClose();
    const s = await refresh();
    const count = s?.baby ? s.baby.teethRecords.reduce((sum, r) => sum + r.idx.length, 0) : 0;
    toast('出牙记录已更新：已长 ' + count + '/20 颗', 'ok');
  };

  const deleteRecord = async (id: string) => {
    const rec = records.find((r) => r.id === id);
    try {
      await apiDelete('/api/records/' + id);
      await refresh();
      toast('已删除这条' + (rec ? typeLabel(rec.type).label : '') + '记录，附带照片已一并清理', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  /* ---------- 出牙 ---------- */
  const addTooth = async (idxs: number[]) => {
    try {
      await apiPost('/api/teeth', { babyId: baby.id, idx: idxs });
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
  function openMsPicker() {
    if (!hasBaby) return;
    openLayer('msPickLayer');
  }
  const openDetail = (id: string) => {
    const m = catalog.find((x) => x.id === id);
    if (!m || !m.recorded) return;
    setCurrentMsId(id);
    setMsEditing(false);
    openLayer('detailLayer');
  };

  /* 里程碑详情编辑：照片（先上传预览，保存时一起提交）、日期、备注（里程碑只记日期，不记时分） */
  const startMsEdit = () => {
    if (!currentMs) return;
    setMsEdit({
      date: currentMs.date || today,
      note: currentMs.note || '',
      photoUrl: currentMs.photo || null,
      photoId: currentMs.photoId || null,
      originalPhotoUrl: currentMs.photoOriginal || null,
      originalPhotoId: currentMs.photoOriginalId || null,
      art: currentMs.photo || currentMs.photoOriginal ? null : currentMs.media || null,
      uploadText: null,
    });
    setMsEditing(true);
  };

  const cancelMsEdit = () => {
    if (msSaving) return;
    if (msEdit.uploadText) {
      toast('照片还在处理中，请稍候', 'info');
      return;
    }
    setMsEditing(false);
  };

  const pickMsPhoto = async (cropped: File | null | undefined, original?: File | null) => {
    if (!cropped || !currentMs) return;
    const src = original || cropped;
    if (!/^image\//.test(src.type || '')) {
      toast('只支持 JPG / PNG / WebP 等图片文件', 'err');
      return;
    }
    setMsEdit((prev) => ({ ...prev, uploadText: '正在压缩照片…' }));
    try {
      const up = await uploadCroppedPhotoPair(src, cropped, (st) => {
        setMsEdit((prev) => ({
          ...prev,
          uploadText: st.stage === 'compress' ? '正在压缩照片…' : st.stage === 'upload' ? '正在上传… ' + st.pct + '%' : '正在处理…',
        }));
      });
      setMsEdit((prev) => ({
        ...prev,
        photoUrl: up.photo.url,
        photoId: up.photo.id,
        originalPhotoUrl: up.original.url,
        originalPhotoId: up.original.id,
        art: null,
        uploadText: null,
      }));
    } catch (e) {
      setMsEdit((prev) => ({ ...prev, uploadText: null }));
      toast(errMsg(e), 'err');
    }
  };

  const clearMsPhoto = () => {
    setMsEdit((prev) => ({ ...prev, photoUrl: null, photoId: null, originalPhotoUrl: null, originalPhotoId: null, art: null }));
  };

  const msPhotoCropHook = usePhotoCrop({ toast, onCropped: (cropped, original) => pickMsPhoto(cropped, original) });

  const saveMsEdit = async () => {
    if (!currentMs || msSaving) return;
    if (msEdit.uploadText) {
      toast('照片还在处理中，请稍候', 'info');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(msEdit.date)) {
      toast('请选择日期', 'err');
      return;
    }
    if (msEdit.date > today) {
      toast('日期不能晚于今天', 'err');
      return;
    }
    setMsSaving(true);
    try {
      await apiPatch('/api/milestones/' + currentMs.id, {
        date: msEdit.date,
        note: msEdit.note.trim(),
        photoMediaId: msEdit.photoId,
        photoOriginalMediaId: msEdit.photoId ? msEdit.originalPhotoId || null : null,
        art: msEdit.art,
      });
      await refresh();
      setMsSaving(false);
      setMsEditing(false);
      toast('里程碑已更新', 'ok');
    } catch (e) {
      setMsSaving(false);
      toast(errMsg(e), 'err');
    }
  };

  /* 清除里程碑记录：保留卡片，清空照片 / 日期时间 / 备注并删除时间线记录 */
  const clearMsRecord = async (id: string) => {
    if (msClearing) return;
    setMsClearing(true);
    try {
      await apiDelete('/api/milestones/' + id + '/record');
      setMsClearId(null);
      if (currentMsId === id) closeLayer('detailLayer');
      await refresh();
      toast('已清除记录：照片、时间和备注已移除，可重新记录', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setMsClearing(false);
    }
  };

  const openShareForMs = (m: { id: string }) => {
    setShareReq({ kind: 'milestone', id: m.id });
    openLayer('shareLayer');
  };
  const openShareForRec = (rec: Rec) => {
    setShareReq({ kind: 'record', id: rec.id });
    openLayer('shareLayer');
  };

  const addMsItem = async (title: string, age: string) => {
    try {
      await apiPost('/api/babies/' + baby.id + '/milestones', { title, age });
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

  /* ---------- 疫苗 ---------- */
  const toggleVaccine = async (v: VaccineItem) => {
    try {
      await apiPatch('/api/vaccines/' + v.id, { done: !v.done });
      await refresh();
      toast(v.done ? '已取消完成「' + v.name + '」' : '已完成「' + v.name + '」', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
      throw e;
    }
  };

  /* ---------- 设置 ---------- */
  const saveDevice = async () => {
    const v = deviceNameInput.trim();
    if (!v) {
      toast('设备名不能为空', 'err');
      deviceInputRef.current?.focus();
      return;
    }
    try {
      const r = await apiPatch<{ settings: ApiSettings }>('/api/settings', { deviceName: v });
      setState((prev) => (prev ? { ...prev, settings: r.settings } : prev));
      await refresh();
      toast('设备已命名为「' + v + '」', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const pickTheme = (p: ThemePref) => {
    setPref(p);
    toast('主题已切换为「' + THEME_LABEL[p] + '」', 'info');
  };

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

  const refreshStats = async () => {
    if (statsRefreshing) return;
    setStatsRefreshing(true);
    await refresh();
    statsTimer.current = window.setTimeout(() => {
      setStatsRefreshing(false);
      toast('统计已刷新', 'info');
    }, 500);
  };

  /* ---------- AI 帮记 ---------- */
  const openAI = () => {
    setAiOpen(true);
    openLayer('aiLayer');
  };

  const saveAiDrafts = async (drafts: AiDraft[], text: string): Promise<boolean> => {
    if (!hasBaby) {
      toast('请先添加宝宝档案', 'err');
      return false;
    }
    try {
      let n = 0;
      for (const d of drafts) {
        await apiPost('/api/records', {
          babyId: baby.id,
          date: (d.sleep && /^\d{4}-\d{2}-\d{2}T/.test(d.sleep.start) ? d.sleep.start.slice(0, 10) : '') || today,
          type: d.type,
          time: d.time,
          title: d.title,
          detail: d.detail,
          height: d.height,
          weight: d.weight,
          sleep: d.sleep,
          source: 'AI',
        });
        n++;
      }
      closeLayer('aiLayer');
      afterFormClose();
      await refresh();
      toast('AI 帮记已保存 ' + n + ' 条记录', 'ok');
      void text;
      return true;
    } catch (e) {
      toast(errMsg(e), 'err');
      return false;
    }
  };

  const aiFallback = (text: string) => {
    closeLayer('aiLayer');
    openForm('note', text);
    toast('已回退为备注，内容没有丢', 'info');
  };

  const aiGoSettings = () => {
    closeLayer('aiLayer');
    showScreen('settings');
    if (contentRef.current) contentRef.current.scrollTop = 0;
  };

  /* ---------- 渲染：记录页（全部数据，按日期分隔，动态加载） ---------- */
  const openRecordDetail = (id: string) => {
    if (!records.some((r) => r.id === id)) return;
    setDetailRecId(id);
    openLayer('recordLayer');
  };
  const detailRec = detailRecId ? records.find((r) => r.id === detailRecId) || null : null;

  const renderTimeline = () => {
    if (!tlList.length) {
      const filtered = !!(tlDate || tlType);
      return (
        <div className="empty">
          <span style={{ width: 170 }} aria-hidden="true">
            <Art kind="empty" />
          </span>
          <span className="empty__title">{records.length ? '没有符合条件的记录' : '还没有记录'}</span>
          <span style={{ fontSize: '13.5' }}>
            {records.length ? '换个日期或分类试试；清空查找条件即可恢复全部记录。' : '点底部“+”记一笔吧。'}
          </span>
          {filtered ? (
            <button
              type="button"
              className="btn btn--sm"
              id="tlClear"
              onClick={() => {
                setTlDate('');
                setTlType('');
              }}
            >
              清空查找
            </button>
          ) : null}
        </div>
      );
    }
    const shown = tlList.slice(0, tlInc.limit);
    const groups = groupByDate(shown, today);
    const totals = new Map<string, number>();
    for (const r of tlList) {
      const d = r.date || today;
      totals.set(d, (totals.get(d) || 0) + 1);
    }
    const item = (r: Rec) => {
      const m = TYPES[r.type] || TYPES.note;
      const srcBadge =
        r.source === 'AI' || r.source === 'ai' ? (
          <span className="src src--ai">
            <Icon name="sparkle" size="13px" />
            AI 帮记
          </span>
        ) : r.source === 'import' || r.source === '导入' ? (
          <span className="src src--import">
            <Icon name="download" size="13px" />
            导入
          </span>
        ) : (
          <span className="src">
            <Icon name="pencil" size="13px" />
            手动
          </span>
        );
      return (
        <article
          key={r.id}
          className="tl-item tl-item--clickable"
          role="button"
          tabIndex={0}
          aria-label={'展开记录详情：' + r.title}
          onClick={() => openRecordDetail(r.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openRecordDetail(r.id);
            }
          }}
        >
          <span className="tl-time">{r.type === 'milestone' ? '' : r.time}</span>
          <div className="card tl-card">
            <div className="tl-card__head">
              <span className={'tl-card__ico tone-' + m.tone}>
                <Icon name={m.icon} size="17px" />
              </span>
              <span className="tl-card__title">{r.title}</span>
            </div>
            {r.media || r.photo ? (
              <div className="tl-card__media art-thumb" style={{ border: '2px solid var(--line)' }}>
                {r.photo ? <img className="photo-thumb" src={r.photo} alt="记录照片" /> : <Art kind={r.media as string} />}
              </div>
            ) : null}
            {r.detail ? <p className="tl-card__detail">{r.detail}</p> : null}
            <div className="tl-card__foot">
              {srcBadge}
              <span className="badge badge--muted">{m.label}</span>
              <button
                type="button"
                className="tl-del"
                aria-label="删除这条记录"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteRecord(r.id);
                }}
              >
                <Icon name="trash" size="18px" />
              </button>
            </div>
          </div>
        </article>
      );
    };
    return (
      <>
        {groups.map((g) => (
          <section key={g.date} className="tl-daygroup" aria-label={dateLabelYMD(g.date)}>
            <div className="tl-day">
              <span className="tl-day__label">
                <Icon name="today" size="14px" />
                {dateLabelYMD(g.date)}
              </span>
              {g.date === today ? <span className="badge badge--y">今天</span> : null}
              <span className="tl-day__count">{totals.get(g.date) || g.items.length} 条</span>
              <span className="tl-day__week">周{weekdayCN(g.date)}</span>
            </div>
            <div className="tl-daygroup__items">{g.items.map(item)}</div>
          </section>
        ))}
        <div className="tl-more" ref={tlInc.sentinelRef}>
          {tlInc.hasMore ? (
            <button type="button" className="btn btn--ghost btn--sm tl-more__btn" id="tlLoadMore" onClick={tlInc.loadMore}>
              <Icon name="chevron-down" size="15px" />
              已显示 {shown.length} / {tlList.length} 条 · 加载更多
            </button>
          ) : (
            <span className="tl-more__hint">已显示全部 {tlList.length} 条记录</span>
          )}
        </div>
      </>
    );
  };

  /* ---------- 渲染：里程碑 ---------- */
  const renderMilestones = () => {
    if (!hasBaby) return <div className="card">{renderOnboarding(true)}</div>;
    const all = catalog;
    const done = all.filter((x) => x.recorded);
    const todo = all.filter((x) => !x.recorded);
    const list = msFilter === 'done' ? done : msFilter === 'todo' ? todo : all;
    if (!list.length) {
      return (
        <div className="empty">
          <span style={{ width: 160 }} aria-hidden="true">
            <Art kind={msFilter === 'todo' ? 'balloon' : 'empty'} />
          </span>
          <span className="empty__title">{msFilter === 'todo' ? '所有项目都记录完成啦' : msFilter === 'done' ? '还没有记录里程碑' : '还没有里程碑项目'}</span>
          <span style={{ fontSize: '13.5px' }}>
            {msFilter === 'todo' ? '可以在“管理项目”里添加新的固定项目。' : msFilter === 'done' ? '点右上角“记录”，从固定项目里选一个开始。' : '点右上角“管理项目”添加。'}
          </span>
        </div>
      );
    }
    return list.map((m) => {
      if (m.recorded) {
        const mediaHtml = m.photo ? <img className="photo-thumb" src={m.photo} alt={m.title + ' 的照片'} /> : m.media ? <Art kind={m.media} /> : null;
        return (
          <div
            key={m.id}
            className="card ms-card ms-card--recorded"
            role="button"
            tabIndex={0}
            onClick={() => openDetail(m.id)}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openDetail(m.id);
              }
            }}
          >
            {mediaHtml ? (
              <span className="ms-card__media art-thumb" style={{ display: 'block' }}>
                {mediaHtml}
                <span className="ms-card__date num">{m.date.replace(/-/g, '.')}</span>
              </span>
            ) : (
              <span className="ms-card__body" style={{ paddingTop: 8 }}>
                <span className="ms-card__date num" style={{ position: 'static', display: 'inline-block', width: 'max-content' }}>
                  {m.date.replace(/-/g, '.')}
                </span>
              </span>
            )}
            <span className="ms-card__body">
              <span className="ms-card__title">{m.title}</span>
              {m.note ? <span className="ms-card__note od-clamp-2">{m.note}</span> : null}
              <span className="ms-card__foot">
                <span className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
                  <span className="badge badge--y">{m.age}</span>
                  <span className="badge badge--m">
                    <Icon name="check" size="13px" />
                    已记录
                  </span>
                </span>
                <span className="ms-card__more">查看详情 <Icon name="chevron-right" size="15px" /></span>
              </span>
            </span>
          </div>
        );
      }
      return (
        <div key={m.id} className="card ms-card ms-card--todo" data-ms-todo={m.id}>
          <span className="ms-card__body" style={{ padding: '4px 4px 2px' }}>
            <span className="od-cluster" style={{ '--od-gap': '6px' } as CSSProperties}>
              <span className="badge badge--y">{m.age}</span>
              <span className="badge badge--muted">未记录</span>
            </span>
            <span className="ms-card__title">{m.title}</span>
            <span className="ms-card__foot">
              <span className="card-sub">{m.group} · 只能记录一次</span>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => openForm('milestone', null, m.id)}>
                <Icon name="plus" size="15px" />
                去记录
              </button>
            </span>
          </span>
        </div>
      );
    });
  };

  /* ---------- 渲染：疫苗（只读清单，点 ✓ 完成 / 取消完成） ---------- */
  const renderVaccinesScreen = (): ReactNode => {
    const { pending, done } = sortVaccines(baby.vaccines, baby.birthDate, today);
    const todayMs = new Date(today + 'T00:00:00').getTime();
    const toggle = async (v: VaccineItem) => {
      if (vacBusyId) return;
      setVacBusyId(v.id);
      try {
        await toggleVaccine(v);
      } catch {
        /* toggleVaccine 已弹错误提示 */
      } finally {
        setVacBusyId(null);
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
            disabled={vacBusyId === v.id}
            aria-label={v.done ? '取消完成 ' + v.name : '标记完成 ' + v.name}
            onClick={() => toggle(v)}
          >
            {v.done ? <Icon name="check" size="18px" /> : vacBusyId === v.id ? <span className="spin">…</span> : null}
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
      <>
        <div className="card ms-summary">
          <div className="ms-summary__text">
            <span className="ms-summary__num od-nowrap">
              {pending.length} <small>项待接种</small> · {done.length} <small>项已完成</small>
            </span>
            <span className="card-sub">{baby.name} · 越接近今天的越靠上；已完成按完成时间倒序排在下面</span>
          </div>
          <div className="progress">
            <div className="progress__bar" style={{ width: (pending.length + done.length ? Math.round((done.length / (pending.length + done.length)) * 100) : 0) + '%' }} />
          </div>
        </div>
        {!pending.length && !done.length ? (
          <div className="empty">
            <span aria-hidden="true">
              <Mascot kind="rabbit" size={96} />
            </span>
            <span className="empty__title">还没有疫苗项目</span>
            <span style={{ fontSize: '13.5' }}>请到桌面端「疫苗接种」页添加。</span>
          </div>
        ) : (
          <>
            <div className="sec-head" style={{ marginTop: 14 }}>
              <h3>
                待接种 <span className="badge badge--b">{pending.length}</span>
              </h3>
              <span className="card-sub">按计划日期与今天的距离由近到远</span>
            </div>
            {pending.length ? <div className="vaccine-list">{pending.map(row)}</div> : <p className="card-sub">所有疫苗都已完成啦。</p>}
            {done.length ? (
              <>
                <div className="sec-head">
                  <h3>
                    已完成 <span className="badge badge--m">{done.length}</span>
                  </h3>
                  <span className="card-sub">按完成日期倒序</span>
                </div>
                <div className="vaccine-list">{done.map(row)}</div>
              </>
            ) : null}
            <p className="card-sub" style={{ textAlign: 'center', marginTop: 14 }}>
              点 ○ 标记完成，点已完成的 ✓ 取消完成；增删改项目、修改完成日期请在桌面端「疫苗接种」页操作
            </p>
          </>
        )}
      </>
    );
  };

  /* ---------- 渲染：统计（全部来自真实记录；小组件可用 ↑ ↓ 人工排序，顺序存本机） ---------- */
  const renderStatsBody = (): ReactNode => {
    if (statsRefreshing) {
      return (
        <>
          <div className="card" style={{ display: 'grid', gap: 10 }}>
            <div className="skeleton" style={{ height: 22, width: '46%' }} />
            <div className="skeleton" style={{ height: 150 }} />
            <div className="skeleton" style={{ height: 14, width: '64%' }} />
          </div>
          <div className="card" style={{ display: 'grid', gap: 10 }}>
            <div className="skeleton" style={{ height: 22, width: '52%' }} />
            <div className="skeleton" style={{ height: 130 }} />
          </div>
        </>
      );
    }
    if (!hasBaby) return null;
    const stats = computeBabyStats(records, today);
    const hRange = chartRange(stats.height, 1.5, 4);
    const wRange = chartRange(stats.weight, 0.4, 1.5);
    const labels = stats.weekLabels.map((l) => String(+l.slice(3)));
    const totalFeeds = stats.feedCounts.reduce((a, b) => a + b, 0);
    const totalDiapers = stats.diaperCounts.reduce((a, b) => a + b, 0);
    const recentMs = catalog
      .filter((x) => x.recorded)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .slice(0, 5);
    const emptyBlock = (text: string) => (
      <div className="chart-empty">
        <Mascot kind="rabbit" size={56} />
        <span>{text}</span>
      </div>
    );
    const order = statOrder.order;
    const total = order.length;
    const head = (id: StatWidgetId, title: ReactNode, note: ReactNode, extra?: ReactNode) => (
      <div className="chart-head">
        <span className="chart-title">{title}</span>
        <span className="chart-head__right">
          {note != null ? <span className="chart-note">{note}</span> : null}
          {extra}
          <WidgetTools compact index={order.indexOf(id)} total={total} name={STAT_WIDGETS.find((w) => w.id === id)?.name || ''} onMove={(d) => statOrder.move(id, d)} />
        </span>
      </div>
    );
    const renderWidget = (id: StatWidgetId, idx: number): ReactNode => {
      const attrs = { 'data-stat-widget': id, style: { '--i': idx } as CSSProperties };
      if (id === 'vaccine') {
        return (
          <div key={id} className="card chart-card" id="statsVaccine" {...attrs}>
            {head(
              'vaccine',
              '疫苗接种情况',
              null,
              <button type="button" className="sec-head__more" onClick={() => showScreen('vaccines')}>
                全部疫苗 <Icon name="chevron-right" size="14px" />
              </button>,
            )}
            <VaccineBrief vaccines={baby.vaccines} birthDate={baby.birthDate} today={today} variant="mobile" />
            <div className="card-sub">只显示三条：上次接种的疫苗，以及即将接种的两支疫苗和计划接种时间 · 到「疫苗」页可勾选完成</div>
          </div>
        );
      }
      if (id === 'height') {
        return (
          <div key={id} className="card chart-card" {...attrs}>
            {head('height', '身高曲线', stats.height.length ? stats.height.length + ' 条记录' : '暂无记录')}
            <div className="legend">
              <span>
                <i style={{ background: 'var(--blue)' }} />
                身高 cm
              </span>
            </div>
            {stats.height.length ? (
              <MobileLineChart series={[{ name: '身高曲线', color: 'var(--blue)', axis: 'left', min: hRange.min, max: hRange.max, points: stats.height }]} />
            ) : (
              emptyBlock('还没有身高记录 · 在“+ → 身高体重”里记一次')
            )}
            {stats.height.length ? (
              <div className="card-sub">
                最新身高 {stats.height[stats.height.length - 1].v} cm
                {stats.height.length > 1 ? ' · 首末相差 ' + (stats.height[stats.height.length - 1].v - stats.height[0].v).toFixed(1) + ' cm' : ''}
              </div>
            ) : null}
          </div>
        );
      }
      if (id === 'weight') {
        return (
          <div key={id} className="card chart-card" {...attrs}>
            {head('weight', '体重曲线', stats.weight.length ? stats.weight.length + ' 条记录' : '暂无记录')}
            <div className="legend">
              <span>
                <i style={{ background: 'var(--mint)' }} />
                体重 kg
              </span>
            </div>
            {stats.weight.length ? (
              <MobileLineChart series={[{ name: '体重曲线', color: 'var(--mint)', axis: 'left', min: wRange.min, max: wRange.max, points: stats.weight }]} />
            ) : (
              emptyBlock('还没有体重记录 · 在“+ → 身高体重”里记一次')
            )}
            {stats.weight.length ? (
              <div className="card-sub">
                最新体重 {stats.weight[stats.weight.length - 1].v} kg
                {stats.weight.length > 1 ? ' · 首末相差 ' + (stats.weight[stats.weight.length - 1].v - stats.weight[0].v).toFixed(1) + ' kg' : ''}
              </div>
            ) : null}
          </div>
        );
      }
      if (id === 'sleep') {
        return (
          <div key={id} className="card chart-card" {...attrs}>
            {head('sleep', '睡眠作息', '最近 7 天')}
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
                <i style={{ background: 'var(--coral)' }} />
                右侧：起夜次数
              </span>
            </div>
            {stats.sleepDays.length ? (
              <>
                <SleepRhythmChart days={stats.sleepDays} compact />
                <div className="card-sub">横轴 00:00 → 24:00（24 小时制）· 跨夜睡眠按天拆分 · 平均 {stats.avgSleep.hours} 小时 / 天 · 平均起夜 {stats.avgSleep.wakes} 次</div>
              </>
            ) : (
              emptyBlock('最近 7 天还没有睡眠记录 · 在“+ → 睡眠”里记一次')
            )}
          </div>
        );
      }
      if (id === 'feed') {
        return (
          <div key={id} className="card chart-card" {...attrs}>
            {head('feed', '喂养次数', '共 ' + totalFeeds + ' 次')}
            <MobileBarChart labels={labels} values={stats.feedCounts} color="var(--blue)" />
            <div className="card-sub">{totalFeeds ? '最近 7 天' : '最近 7 天还没有记录'}</div>
          </div>
        );
      }
      if (id === 'diaper') {
        return (
          <div key={id} className="card chart-card" {...attrs}>
            {head('diaper', '排便次数', '共 ' + totalDiapers + ' 次')}
            <MobileBarChart labels={labels} values={stats.diaperCounts} color="var(--yellow)" />
            <div className="card-sub">{totalDiapers ? '最近 7 天' : '最近 7 天还没有记录'}</div>
          </div>
        );
      }
      if (id === 'teeth') {
        return (
          <div key={id} className="card chart-card stat-tooth" {...attrs}>
            {head('teeth', '牙齿成长', '已长 ' + baby.teeth + ' / 20 颗')}
            <ToothPanel baby={baby} sel={[]} onSelChange={() => {}} menuId={null} onMenuChange={() => {}} onAdd={() => {}} onDelete={() => {}} onDateChange={() => {}} toast={toast} layout="stack" readOnly />
            <div className="card-sub">{baby.teeth ? '在底部「+ → 出牙」里可以修改萌出日期或删除记录。' : '还没有萌出记录 · 在底部「+ → 出牙」里记下第一颗小牙。'}</div>
          </div>
        );
      }
      return (
        <div key={id} className="card chart-card" {...attrs}>
          {head('milestone', '里程碑', '最近 5 个')}
          {recentMs.length ? (
            <div className="ms-mini">
              {recentMs.map((m) => (
                <div key={m.id} className="ms-mini__row">
                  <span className="ms-mini__date">{m.date}</span>
                  <span className="ms-mini__title">{m.title}</span>
                  <span className="tone-c" style={{ display: 'inline-flex', width: 28, height: 28, alignItems: 'center', justifyContent: 'center', border: '1.5px solid var(--line)', borderRadius: '9px 11px 10px 12px' }}>
                    <Icon name="milestone" size="15px" />
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="card-sub">还没有已记录的里程碑。</p>
          )}
        </div>
      );
    };
    return <>{order.map((id, idx) => renderWidget(id, idx))}</>;
  };

  /* ---------- 渲染：设置 ---------- */
  const themeDesc =
    pref === 'system'
      ? '跟随这台设备的系统外观，当前显示为' + (resolved === 'dark' ? '黑夜' : '白天') + '。'
      : pref === 'light'
        ? '始终使用奶油白纸张底。'
        : '深蓝灰底 + 暖色点缀，保留手绘描边和贴纸投影。';

  /* ---------- 弹层数据 ---------- */
  const todoMs = catalog.filter((x) => !x.recorded);
  const pickGroups: string[] = [];
  const pickMap: Record<string, typeof todoMs> = {};
  todoMs.forEach((m) => {
    if (!pickMap[m.age]) {
      pickMap[m.age] = [];
      pickGroups.push(m.age);
    }
    pickMap[m.age].push(m);
  });

  const currentMs = currentMsId ? catalog.find((x) => x.id === currentMsId) || null : null;
  const msShowPhoto = msEditing ? msEdit.originalPhotoUrl || msEdit.photoUrl : currentMs?.photoOriginal || currentMs?.photo || null;
  const msShowArt = msEditing ? (msEdit.photoUrl || msEdit.originalPhotoUrl ? null : msEdit.art) : currentMs?.photo || currentMs?.photoOriginal ? null : currentMs?.media || null;
  const msHasMedia = !!(msShowPhoto || msShowArt);
  const pendingVaccines = sortVaccines(baby.vaccines, baby.birthDate, today).pending;

  let shareCard: ShareCardData | null = null;
  if (shareReq?.kind === 'milestone') {
    const it = catalog.find((x) => x.id === shareReq.id);
    if (it) shareCard = { id: it.id, title: it.title, note: it.note, date: it.date, photo: it.photo || null, art: it.media || null, type: 'milestone' };
  } else if (shareReq?.kind === 'record') {
    const r = records.find((x) => x.id === shareReq.id);
    if (r) shareCard = { id: r.id, title: r.title, note: r.detail, date: r.date || today, photo: r.photo || null, art: r.media || null, type: r.type };
  }

  function renderOnboarding(compact = false) {
    return (
      <div className="onboarding-card">
        <span aria-hidden="true">
          <Mascot kind="rabbit" size={compact ? 84 : 104} />
        </span>
        <b className="hand onboarding-card__title">{compact ? '还没有宝宝档案' : '欢迎使用宝宝成长记'}</b>
        <span className="card-sub">
          添加第一个宝宝后，会自动带上一份国家免疫规划疫苗清单（22 剂次）和 24 项里程碑模板，都可以随时修改。
        </span>
        <button type="button" className="btn btn--primary" id="mobileAddFirstBaby" onClick={() => openProfile('new')}>
          <Icon name="plus" size="18px" />
          添加宝宝
        </button>
      </div>
    );
  }

  /* ---------- 首次加载 ---------- */
  if (!state) {
    return (
      <div className="phone-stage">
        <div className="phone-frame" data-phone-shell data-platform="neutral">
          <section className="phone-screen" data-phone-screen>
            <div className="loading-screen">
              {bootErr ? (
                <div className="card" style={{ display: 'grid', gap: 10, padding: 20 }}>
                  <b>加载失败：{bootErr}</b>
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
              ) : (
                <div className="card" style={{ display: 'grid', gap: 10, padding: 20, width: '100%' }}>
                  <div className="skeleton" style={{ height: 22, width: '52%' }} />
                  <div className="skeleton" style={{ height: 120 }} />
                  <span className="card-sub">正在加载数据…</span>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className={'phone-stage' + (deviceMode ? ' phone-stage--device' : '')} data-device={deviceMode ? 'true' : undefined}>
      <div className="phone-frame" data-phone-shell data-platform="neutral">
        <span className="hardware-button volume" aria-hidden="true" />
        <span className="hardware-button power" aria-hidden="true" />

        <section className="phone-screen" data-phone-screen>
          <main
            className="phone-content"
            data-phone-content
            ref={contentRef}
            onScroll={(e) => {
              const st = e.currentTarget.scrollTop;
              setShowTop((prev) => {
                const next = st > 360;
                return next === prev ? prev : next;
              });
            }}
          >
            <div className="m-app">
              {/* ================= 记录 ================= */}
              <section className="screen" id="screen-today" aria-label="记录" hidden={screen !== 'today'}>
                <div className="topline">
                  <div className="topline__app">
                    <span aria-hidden="true">
                      <Mascot kind="bear" size={38} />
                    </span>
                    <div>
                      <span className="topline__name">宝宝成长记</span>
                      <span className="topline__date" id="todayDate">
                        {dateCN(today)}
                      </span>
                    </div>
                  </div>
                  <button type="button" className="icon-btn" id="settingsBtn" aria-label="设置" title="设置" onClick={() => showScreen('settings')}>
                    <Icon name="settings" size="20px" />
                  </button>
                </div>

                {!hasBaby ? (
                  renderOnboarding()
                ) : (
                  <>
                    <div
                      className="card baby-card baby-card--clickable"
                      role="button"
                      tabIndex={0}
                      aria-label="打开宝宝档案"
                      onClick={() => openProfile(baby.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openProfile(baby.id);
                        }
                      }}
                    >
                      <div className="baby-card__top">
                        <span className="baby-card__avatar" id="babyAvatar">
                          {baby.avatarUrl ? <img src={baby.avatarUrl} alt="宝宝头像" /> : <Mascot kind={baby.art} size={62} />}
                        </span>
                        <div>
                          <div className="baby-card__name">
                            <h2 id="babyName">{baby.name}</h2>
                            <span className="badge badge--y" id="babyAge">
                              {baby.age}
                            </span>
                            {baby.bloodType ? <span className="badge badge--c">血型 {baby.bloodType}</span> : null}
                          </div>
                          <div className="baby-card__meta" id="babyMeta">
                            {baby.meta} · 点卡片看档案
                          </div>
                        </div>
                        <button
                          type="button"
                          className="icon-btn baby-card__switch"
                          id="babySwitch"
                          aria-label="切换宝宝"
                          onClick={(e) => {
                            e.stopPropagation();
                            openLayer('babySheet');
                          }}
                        >
                          <Icon name="swap" size="20px" />
                        </button>
                      </div>
                    </div>

                    <div className="m-filter" role="search" aria-label="查找记录（排序、日期与分类）">
                      <button
                        type="button"
                        className={'icon-btn m-filter__sort' + (sortOrder === 'asc' ? ' is-asc' : '')}
                        id="sortToggle"
                        data-order={sortOrder}
                        aria-label={sortOrder === 'desc' ? '当前按时间倒序，点击切换为正序' : '当前按时间正序，点击切换为倒序'}
                        title={sortOrder === 'desc' ? '时间倒序（点击切换为正序）' : '时间正序（点击切换为倒序）'}
                        onClick={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
                      >
                        <Icon name="swap" size="19px" />
                      </button>
                      <DatePickButton
                        value={tlDate}
                        onChange={setTlDate}
                        placeholder="全部日期"
                        ariaLabel="按日期查找记录"
                        id="tlDate"
                        className="m-filter__date"
                        showIcon={false}
                        title="按日期查找：点击任意位置选择日期"
                      />
                      {tlDate ? (
                        <button type="button" className="icon-btn icon-btn--plain m-filter__clear" id="tlDateClear" aria-label="清除日期" title="清除日期" onClick={() => setTlDate('')}>
                          <Icon name="close" size="16px" />
                        </button>
                      ) : null}
                      <PillSelect
                        className="m-filter__cat"
                        id="tlType"
                        value={tlType}
                        onChange={(v) => setTlType(v as '' | RecType)}
                        ariaLabel="按分类筛选"
                        title="按分类筛选"
                        options={[{ value: '', label: '全部分类' }, ...TYPE_KEYS.map((t) => ({ value: t, label: TYPES[t].label }))]}
                      />
                    </div>
                    <div className="timeline" id="todayTimeline">
                      {renderTimeline()}
                    </div>
                  </>
                )}
              </section>

              {/* ================= 里程碑 ================= */}
              <section className="screen" id="screen-milestones" aria-label="里程碑" hidden={screen !== 'milestones'}>
                <div className="topline">
                  <div>
                    <span className="topline__name">里程碑</span>
                    <span className="topline__date" id="msSub">
                      {hasBaby ? '和' + baby.name + '一起收藏的小小时刻' : '固定项目来自儿童发育行为评估表'}
                    </span>
                  </div>
                  {hasBaby ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn--sm" id="msManageBtn" onClick={() => openLayer('msManageLayer')}>
                        管理项目
                      </button>
                      <button type="button" className="btn btn--primary btn--sm" id="msAddBtn" onClick={openMsPicker}>
                        <Icon name="plus" size="16px" />
                        记录
                      </button>
                    </div>
                  ) : null}
                </div>
                {!hasBaby ? (
                  <div className="card">{renderOnboarding(true)}</div>
                ) : (
                  <>
                    <div className="card ms-summary">
                      <div className="ms-summary__text">
                        <span className="ms-summary__num od-nowrap" id="msProgressNum">
                          {catalog.filter((x) => x.recorded).length} <small>/ {catalog.length} 项已记录</small>
                        </span>
                        <span className="card-sub">每个项目只能记录一次，记录了就不会重复添加</span>
                      </div>
                      <div className="progress">
                        <div
                          className="progress__bar"
                          id="msProgressBar"
                          style={{ width: (catalog.length ? Math.round((catalog.filter((x) => x.recorded).length / catalog.length) * 100) : 0) + '%' }}
                        />
                      </div>
                    </div>
                    <div className="chip-row od-rail" role="group" aria-label="筛选里程碑" style={{ marginBottom: 14, paddingLeft: 0, paddingRight: 0 }}>
                      <button type="button" className="chip chip--touch" aria-pressed={msFilter === 'all'} onClick={() => setMsFilter('all')}>
                        全部项目
                      </button>
                      <button type="button" className="chip chip--touch" aria-pressed={msFilter === 'done'} onClick={() => setMsFilter('done')}>
                        已记录
                      </button>
                      <button type="button" className="chip chip--touch" aria-pressed={msFilter === 'todo'} onClick={() => setMsFilter('todo')}>
                        未记录
                      </button>
                    </div>
                    <div className="ms-list" id="msList">
                      {renderMilestones()}
                    </div>
                  </>
                )}
              </section>

              {/* ================= 疫苗 ================= */}
              <section className="screen" id="screen-vaccines" aria-label="疫苗" hidden={screen !== 'vaccines'}>
                <div className="topline">
                  <div>
                    <span className="topline__name">疫苗接种</span>
                    <span className="topline__date" id="vacSub">
                      {hasBaby ? baby.name + ' · 点 ○ 完成 · 点 ✓ 取消完成' : '按接种月份排好的待办清单'}
                    </span>
                  </div>
                </div>
                {!hasBaby ? <div className="card">{renderOnboarding(true)}</div> : renderVaccinesScreen()}
              </section>

              {/* ================= 统计 ================= */}
              <section className="screen" id="screen-stats" aria-label="统计" hidden={screen !== 'stats'}>
                <div className="topline">
                  <div>
                    <span className="topline__name">统计</span>
                    <span className="topline__date" id="statsSub">
                      {hasBaby ? baby.name + ' · 来自真实记录' : '来自真实记录'}
                    </span>
                  </div>
                  <button type="button" className="icon-btn" id="statsRefresh" aria-label="刷新统计" disabled={statsRefreshing} onClick={refreshStats}>
                    <Icon name="refresh" size="20px" className={statsRefreshing ? 'spin' : undefined} />
                  </button>
                </div>
                {!hasBaby ? (
                  <div className="card">{renderOnboarding(true)}</div>
                ) : (
                  <div className="od-stack" style={{ '--od-gap': '12px' } as CSSProperties} id="statsBody">
                    {screen === 'stats' ? renderStatsBody() : null}
                  </div>
                )}
              </section>

              {/* ================= 设置 ================= */}
              <section className="screen" id="screen-settings" aria-label="设置" hidden={screen !== 'settings'}>
                <div className="topline">
                  <div>
                    <span className="topline__name">设置</span>
                    <span className="topline__date">仅内网使用 · 无需登录</span>
                  </div>
                </div>

                <div className="group-label">
                  <span>
                    <Icon name="baby" size="15px" />
                  </span>
                  宝宝管理
                </div>
                <div className="card set-group" id="babyManage">
                  {babiesList.map((b) => {
                    const on = b.id === babyDetail?.id;
                    return (
                      <div key={b.id} className="baby-row">
                        <span className="baby-row__avatar">
                          {b.avatarUrl ? <img src={b.avatarUrl} alt="宝宝头像" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Mascot kind={b.avatarArt} size={36} />}
                        </span>
                        <span className="set-row__text">
                          <span className="set-row__title">
                            {b.name} {on ? <span className="badge badge--y">当前</span> : null}
                          </span>
                          <span className="set-row__sub">
                            {b.ageText || '未填出生日期'} · 血型 {b.bloodType || '未知'}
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
                  {!babiesList.length ? <div className="baby-row"><span className="set-row__sub">还没有宝宝档案</span></div> : null}
                  <div className="baby-row">
                    <button type="button" className="btn btn--mint btn--sm btn--block" id="addBabyBtn" onClick={() => openProfile('new')}>
                      <Icon name="plus" size="16px" />
                      添加宝宝
                    </button>
                  </div>
                </div>

                <div className="group-label">
                  <span>
                    <Icon name="lock" size="15px" />
                  </span>
                  设备与 AI
                </div>
                <div className="card set-group">
                  <div className="set-row set-row--col">
                    <div className="set-row__text">
                      <span className="set-row__title">设备命名</span>
                      <span className="set-row__sub">用于这台设备写出的审计日志（当前：{settings?.deviceName || '未命名设备'}）。每台设备各自保存，只影响自己。</span>
                    </div>
                    <div className="input-group">
                      <input
                        ref={deviceInputRef}
                        className="input"
                        id="deviceName"
                        aria-label="设备名称"
                        placeholder="例如：我的手机"
                        maxLength={30}
                        value={deviceNameInput}
                        onChange={(e) => setDeviceNameInput(e.target.value)}
                      />
                      <button type="button" className="btn btn--sm" id="deviceSave" onClick={saveDevice}>
                        保存
                      </button>
                    </div>
                  </div>
                  <div className="set-row set-row--col">
                    {screen === 'settings' && settings ? (
                      <AiKeyField
                        settings={settings}
                        inputId="mobileAiKey"
                        toast={toast}
                        onChanged={(s) => setState((prev) => (prev ? { ...prev, settings: s } : prev))}
                      />
                    ) : null}
                  </div>
                </div>

                <div className="group-label">
                  <span>
                    <Icon name="sun" size="15px" />
                  </span>
                  外观主题
                </div>
                <div className="card">
                  <div className="seg" role="radiogroup" aria-label="主题">
                    {(['light', 'dark', 'system'] as const).map((p) => (
                      <button key={p} type="button" className="seg__btn" role="radio" aria-checked={pref === p} data-set-theme={p} onClick={() => pickTheme(p)}>
                        <Icon name={THEME_ICON[p]} size="18px" />
                        {THEME_LABEL[p]}
                      </button>
                    ))}
                  </div>
                  <p className="card-sub" style={{ marginTop: 10 }} id="themeDesc">
                    {themeDesc}
                  </p>
                </div>

                <div className="group-label">
                  <span>
                    <Icon name="cloud" size="15px" />
                  </span>
                  备份与数据
                </div>
                <div className="card set-group">
                  <button
                    type="button"
                    className="set-row"
                    id="dataManageBtn"
                    style={{ width: '100%', border: 0, background: 'none', textAlign: 'left', borderBottom: '1.5px dashed var(--line-soft)' }}
                    onClick={() => openLayer('dataLayer')}
                  >
                    <span className="set-ico tone-b">
                      <Icon name="cloud" size="20px" />
                    </span>
                    <span className="set-row__text">
                      <span className="set-row__title">
                        数据管理与备份{' '}
                        <span className={'badge ' + (backups.length ? 'badge--m' : 'badge--y')}>{backups.length ? '备份正常' : '未备份'}</span>
                      </span>
                      <span className="set-row__sub">
                        {backups.length
                          ? `最近备份 ${backups[0].name} · 已保留 ${backups.length} / 3 份 · 导出 / 导入 / 恢复 / 删除`
                          : '导出迁移包、导入迁移包或备份包、立即备份 · 每日 03:00 自动全量备份'}
                      </span>
                    </span>
                    <span className="set-go">
                      <Icon name="chevron-right" size="20px" />
                    </span>
                  </button>
                  <button type="button" className="set-row" id="auditBtn" style={{ width: '100%', border: 0, background: 'none', textAlign: 'left' }} onClick={openAudit}>
                    <span className="set-ico tone-y">
                      <Icon name="history" size="20px" />
                    </span>
                    <span className="set-row__text">
                      <span className="set-row__title">审计日志</span>
                      <span className="set-row__sub">只记录写操作 · 含手动、AI、导入来源，支持五条件筛选</span>
                    </span>
                    <span className="set-go">
                      <Icon name="chevron-right" size="20px" />
                    </span>
                  </button>
                </div>
                <p className="card-sub" style={{ marginTop: 14, textAlign: 'center' }}>
                  宝宝成长记 · 数据保存在本机 SQLite（Docker 数据卷）
                </p>
              </section>
            </div>
          </main>

          {/* 底部 Tab */}
          <nav className="tabbar" aria-label="主导航">
            {TABS.map((t) => (
              <button key={t.key} type="button" className="tab" aria-current={screen === t.key ? 'page' : undefined} onClick={() => showScreen(t.key)}>
                <Icon name={t.icon} size="22px" />
                <span>{t.label}</span>
              </button>
            ))}
            <button type="button" className="tab tab--plus" id="tabPlus" aria-label="新增记录" onClick={() => (isOpen('recSheet') ? closeLayer('recSheet') : openLayer('recSheet'))}>
              <Icon name="plus" size="26px" />
            </button>
            {TABS_RIGHT.map((t) => (
              <button key={t.key} type="button" className="tab" aria-current={screen === t.key ? 'page' : undefined} onClick={() => showScreen(t.key)}>
                <Icon name={t.icon} size="22px" />
                <span>{t.label}</span>
                {t.key === 'vaccines' && pendingVaccines.length ? <span className="tab__badge" aria-label={pendingVaccines.length + ' 项待接种'}>{pendingVaccines.length > 99 ? '99+' : pendingVaccines.length}</span> : null}
              </button>
            ))}
          </nav>

          {/* 回到顶部（时间线向下滚动后出现，位于 AI 帮记上方） */}
          {screen === 'today' && hasBaby ? (
            <button
              type="button"
              className={'ai-top' + (showTop ? ' is-on' : '')}
              id="backToTop"
              aria-label="回到顶部"
              title="回到顶部"
              tabIndex={showTop ? 0 : -1}
              aria-hidden={!showTop}
              onClick={() => {
                const el = contentRef.current;
                if (!el) return;
                const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                el.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
              }}
            >
              <Icon name="arrow-up" size="20px" />
            </button>
          ) : null}

          {/* AI 帮记悬浮入口（仅记录页且有宝宝时；保留图标，去掉文字） */}
          {screen === 'today' && hasBaby ? (
            <button type="button" className="ai-fab" id="aiFab" aria-label="AI 帮记" title="AI 帮记" onClick={openAI}>
              <Icon name="sparkle" size="22px" />
            </button>
          ) : null}

          {/* 记录类型选择 */}
          {isOpen('recSheet') ? (
            <div className="layer" id="recSheet" style={layerStyle('recSheet')} onClick={backdropClick}>
              <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="recSheetTitle">
                <div className="sheet-handle" />
                <div className="sheet-head">
                  <h3 id="recSheetTitle">记一笔什么？</h3>
                  <button type="button" className="icon-btn icon-btn--plain" aria-label="关闭" onClick={() => closeLayer('recSheet')}>
                    <Icon name="close" size="22px" />
                  </button>
                </div>
                <div className="sheet-body">
                  <div className="type-grid" id="typeGrid">
                    {(['feed', 'sleep', 'diaper', 'growth', 'tooth', 'milestone', 'note'] as const).map((t) => {
                      const m = TYPES[t];
                      return (
                        <button
                          key={t}
                          type="button"
                          className="type-btn"
                          onClick={() => {
                            closeLayer('recSheet');
                            openForm(t);
                          }}
                        >
                          <span className={'type-btn__icon tone-' + m.tone}>
                            <Icon name={m.icon} size="24px" />
                          </span>
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* 记录表单（全屏） */}
          {isOpen('formLayer') && formReq ? (
            <div className="layer-host" style={layerStyle('formLayer')}>
            <FormLayer
              key={formReq.key}
              request={formReq}
              baby={baby}
              onClose={() => closeLayer('formLayer')}
              onSaved={onFormSaved}
              onToothDone={onToothDone}
              onToothAdd={addTooth}
              onToothDelete={deleteTooth}
              onToothDate={changeToothDate}
              toast={toast}
            />
            </div>
          ) : null}

          {/* AI 帮记 */}
          {isOpen('aiLayer') && aiOpen ? (
            <div className="layer-host" style={layerStyle('aiLayer')}>
            <AiLayer
              aiKeySet={!!settings?.aiKeySet}
              initialText={aiText}
              onTextChange={setAiText}
              onClose={() => closeLayer('aiLayer')}
              onGoSettings={aiGoSettings}
              onSaveDrafts={saveAiDrafts}
              onFallback={aiFallback}
              toast={toast}
            />
            </div>
          ) : null}

          {/* 清除里程碑记录确认 */}
          {msClearId ? (
            (() => {
              const cm = catalog.find((x) => x.id === msClearId);
              if (!cm) return null;
              return (
                <div
                  className="crop-modal"
                  id="msClearModal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="msClearTitle"
                  onClick={(e) => {
                    if (e.target === e.currentTarget && !msClearing) setMsClearId(null);
                  }}
                >
                  <div className="crop-card">
                    <div className="crop-head">
                      <h3 id="msClearTitle">清除里程碑记录？</h3>
                      <button type="button" className="icon-btn icon-btn--plain" aria-label="取消清除" disabled={msClearing} onClick={() => setMsClearId(null)}>
                        <Icon name="close" size="20px" />
                      </button>
                    </div>
                    <div className="card card--flat">
                      <b>{cm.title}</b>
                      <p className="card-sub" style={{ marginTop: 4 }}>
                        {cm.date} · 已记录
                      </p>
                    </div>
                    <p className="card-sub">固定项目卡片会保留并恢复为“未记录”；已填写的照片、日期 / 时间与备注会被清空，时间线里的对应记录和照片文件一起删除，之后可以重新记录。</p>
                    <div className="crop-foot">
                      <button type="button" className="btn btn--ghost" disabled={msClearing} onClick={() => setMsClearId(null)}>
                        取消
                      </button>
                      <button type="button" className="btn btn--danger" id="msClearConfirm" disabled={msClearing} onClick={() => void clearMsRecord(cm.id)}>
                        {msClearing ? '清除中…' : '确认清除'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : null}

          {/* 里程碑详情（可点编辑按钮修改照片 / 日期 / 时间 / 备注） */}
          {isOpen('detailLayer') && currentMs ? (
            <div className="layer layer--full" id="detailLayer" style={layerStyle('detailLayer')} onClick={backdropClick}>
              <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="detailTitle">
                <div className="sheet-head" style={{ paddingTop: 6 }}>
                  <button
                    type="button"
                    className="icon-btn icon-btn--plain"
                    aria-label={msEditing ? '取消编辑' : '返回'}
                    disabled={msSaving}
                    onClick={msEditing ? cancelMsEdit : () => closeLayer('detailLayer')}
                  >
                    <Icon name={msEditing ? 'close' : 'chevron-left'} size="22px" />
                  </button>
                  <h3 id="detailTitle">{msEditing ? '编辑里程碑' : '里程碑详情'}</h3>
                  {msEditing ? (
                    <span className="od-spacer" style={{ width: 40, height: 40 }} aria-hidden="true" />
                  ) : (
                    <>
                      <button type="button" className="icon-btn" id="msEditBtn" style={{ width: 40, height: 40, minWidth: 40, minHeight: 40 }} aria-label="编辑里程碑" title="编辑照片、日期和备注" onClick={startMsEdit}>
                        <Icon name="pencil" size="18px" />
                      </button>
                      <button type="button" className="detail-share-btn" id="detailShareBtn2" onClick={() => openShareForMs(currentMs)}>
                        <Icon name="share" size="15px" />
                        分享
                      </button>
                    </>
                  )}
                </div>
                <div className="form-scroll">
                  <div className="form-body" id="detailBody">
                    {msHasMedia ? (
                      <div className="ms-detail-hero art-thumb">
                        {msShowPhoto ? (
                          <img className="photo-thumb" src={msShowPhoto} alt={currentMs.title + ' 的照片'} />
                        ) : (
                          <Art kind={msShowArt as string} />
                        )}
                      </div>
                    ) : (
                      <div className="card card--tape" style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: 22, textAlign: 'center' }}>
                        <span aria-hidden="true">
                          <Mascot kind="rabbit" size={84} />
                        </span>
                        <b className="hand" style={{ fontSize: 18 }}>
                          还没有照片
                        </b>
                        <span className="card-sub">分享时卡片会留白并提示“去拍一张”。</span>
                      </div>
                    )}
                    {msEditing ? (
                      <>
                        <div className="od-cluster" style={{ '--od-gap': '8px' } as CSSProperties}>
                          <button
                            type="button"
                            className="btn btn--blue btn--sm"
                            id="msPhotoPick"
                            disabled={!!msEdit.uploadText || msSaving}
                            onClick={() => msPhotoFileRef.current?.click()}
                          >
                            {msEdit.uploadText ? (
                              <span className="spin" style={{ display: 'inline-flex' }}>
                                <Icon name="refresh" size="16px" />
                              </span>
                            ) : (
                              <Icon name="camera" size="16px" />
                            )}
                            {msEdit.uploadText || (msHasMedia ? '更换照片' : '添加照片')}
                          </button>
                          {msHasMedia ? (
                            <button type="button" className="btn btn--ghost btn--sm" id="msPhotoClear" disabled={!!msEdit.uploadText || msSaving} onClick={clearMsPhoto}>
                              移除照片
                            </button>
                          ) : null}
                          <input
                            ref={msPhotoFileRef}
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            aria-label="选择里程碑照片（可从相册选择或拍照）"
                            onChange={(e) => {
                              msPhotoCropHook.open(e.target.files && e.target.files[0]);
                              e.target.value = '';
                            }}
                          />
                        </div>
                        <div className="form-row">
                          <div className="field">
                            <label htmlFor="msEditDate">
                              日期 <span aria-hidden="true">*</span>
                            </label>
                            <input
                              className="input"
                              type="date"
                              id="msEditDate"
                              max={today}
                              value={msEdit.date}
                              onChange={(e) => setMsEdit((prev) => ({ ...prev, date: e.target.value }))}
                            />
                          </div>
                        </div>
                        <div className="field">
                          <label htmlFor="msEditNote">备注</label>
                          <textarea
                            className="input"
                            id="msEditNote"
                            rows={4}
                            maxLength={300}
                            placeholder="例如：第一次跟着节奏拍手"
                            value={msEdit.note}
                            onChange={(e) => setMsEdit((prev) => ({ ...prev, note: e.target.value }))}
                          />
                        </div>
                        <div className="inline-note">
                          <span>
                            <Icon name="info" size="16px" />
                          </span>
                          <span>保存后会同步更新里程碑与时间线里的记录；日期不能晚于今天，照片可点上方按钮从相册选择或拍照。</span>
                        </div>
                        <div className="od-cluster" style={{ '--od-gap': '8px', alignItems: 'center' } as CSSProperties}>
                          <button
                            type="button"
                            className="btn btn--danger btn--sm"
                            id="msEditClear"
                            disabled={msSaving || !!msEdit.uploadText}
                            onClick={() => setMsClearId(currentMs.id)}
                          >
                            <Icon name="trash" size="15px" />
                            清除记录
                          </button>
                          <span className="card-sub">保留卡片，清空照片、日期与备注，时间线对应记录一并删除。</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <div className="od-cluster" style={{ '--od-gap': '6px', marginBottom: 6 } as CSSProperties}>
                            <span className="badge badge--y">{currentMs.age}</span>
                            <span className="badge badge--muted">{currentMs.group}</span>
                            <span className="badge badge--m">
                              <Icon name="check" size="12px" />
                              已记录
                            </span>
                          </div>
                          <div className="detail-title">{currentMs.title}</div>
                          <span className="detail-date">
                            <Icon name="clock" size="15px" />
                            {currentMs.date} · {baby.name}
                          </span>
                        </div>
                        <div className="card card--flat">
                          <p className="detail-note">{currentMs.note || '还没有写备注。'}</p>
                        </div>
                        <div className="inline-note">
                          <span>
                            <Icon name="info" size="16px" />
                          </span>
                          <span>同一个里程碑每个宝宝只记录一次；点右上角铅笔可编辑照片、日期和备注，点“分享”会用当前照片生成图片卡片。</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                {msEditing ? (
                  <div className="form-foot form-foot--split" id="detailFoot">
                    <button type="button" className="btn btn--ghost" disabled={msSaving || !!msEdit.uploadText} onClick={cancelMsEdit}>
                      取消
                    </button>
                    <button type="button" className="btn btn--primary" id="msEditSave" disabled={msSaving || !!msEdit.uploadText} onClick={() => void saveMsEdit()}>
                      {msSaving ? (
                        <span className="spin" style={{ display: 'inline-flex' }}>
                          <Icon name="refresh" size="18px" />
                        </span>
                      ) : (
                        <Icon name="check" size="18px" />
                      )}
                      {msSaving ? '保存中…' : '保存修改'}
                    </button>
                  </div>
                ) : (
                  <div className="form-foot" id="detailFoot">
                    <button type="button" className="btn btn--ghost" onClick={() => closeLayer('detailLayer')}>
                      返回列表
                    </button>
                    <button type="button" className="btn btn--primary" onClick={() => openShareForMs(currentMs)}>
                      <Icon name="share" size="18px" />
                      生成分享卡片
                    </button>
                  </div>
                )}
              </div>
              {msPhotoCropHook.dialog}
            </div>
          ) : null}

          {/* 分享卡片（里程碑 / 记录共用） */}
          {isOpen('shareLayer') && shareCard ? (
            <div className="layer-host" style={layerStyle('shareLayer')}>
              <ShareLayer key={shareReq?.kind + ':' + shareReq?.id} card={shareCard} babyName={baby.name} onClose={() => closeLayer('shareLayer')} toast={toast} />
            </div>
          ) : null}

          {/* 记录详情（点击时间线条目打开；可编辑备注与照片、分享、删除） */}
          {isOpen('recordLayer') && detailRec ? (
            <div className="layer-host" style={layerStyle('recordLayer')}>
            <RecordDetailLayer
              key={detailRec.id}
              rec={detailRec}
              babyName={baby.name}
              onClose={() => closeLayer('recordLayer')}
              onDelete={() => {
                const id = detailRec.id;
                closeLayer('recordLayer');
                deleteRecord(id);
              }}
              onSaved={async (patch) => {
                await apiPatch('/api/records/' + detailRec.id, patch);
                await refresh();
              }}
              onShare={() => openShareForRec(detailRec)}
              toast={toast}
            />
            </div>
          ) : null}

          {/* 宝宝档案（新增 / 编辑 / 删除） */}
          {isOpen('babyProfileLayer') ? (
            <div className="layer-host" style={layerStyle('babyProfileLayer')}>
            <BabyProfile
              key={profileTarget === 'new' ? 'new' : profileTarget}
              mode="mobile"
              baby={profileTarget !== 'new' && babyDetail && babyDetail.id === profileTarget ? babyDetail : null}
              today={today}
              toast={toast}
              onBack={() => closeLayer('babyProfileLayer')}
              onSaved={async (id, isNew) => {
                await refresh(id);
                if (isNew) {
                  setProfileTarget(id);
                  if (screen !== 'today') showScreen('today');
                }
              }}
              onDeleted={async () => {
                closeLayer('babyProfileLayer');
                await refresh(undefined);
                if (screen !== 'today') showScreen('today');
              }}
            />
            </div>
          ) : null}

          {/* 宝宝切换 */}
          {isOpen('babySheet') ? (
            <div className="layer" id="babySheet" style={layerStyle('babySheet')} onClick={backdropClick}>
              <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="babySheetTitle">
                <div className="sheet-handle" />
                <div className="sheet-head">
                  <h3 id="babySheetTitle">切换宝宝</h3>
                  <button type="button" className="icon-btn icon-btn--plain" aria-label="关闭" onClick={() => closeLayer('babySheet')}>
                    <Icon name="close" size="22px" />
                  </button>
                </div>
                <div className="sheet-body" id="babySheetBody">
                  {babiesList.map((b) => {
                    const on = b.id === babyDetail?.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className="card"
                        style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', background: on ? 'var(--yellow-soft)' : 'var(--surface)' }}
                        onClick={() => switchBaby(b.id)}
                      >
                        <span className="baby-row__avatar" style={{ width: 52, height: 52 }}>
                          {b.avatarUrl ? <img src={b.avatarUrl} alt="宝宝头像" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Mascot kind={b.avatarArt} size={46} />}
                        </span>
                        <span className="od-fill">
                          <span className="set-row__title" style={{ display: 'block' }}>
                            {b.name}
                          </span>
                          <span className="set-row__sub" style={{ display: 'block' }}>
                            {b.ageText || '未填出生日期'} · 血型 {b.bloodType || '未知'}
                          </span>
                        </span>
                        {on ? <span className="badge badge--y">当前</span> : <Icon name="chevron-right" size="18px" />}
                      </button>
                    );
                  })}
                  <button type="button" className="btn btn--mint btn--sm btn--block" onClick={() => { closeLayer('babySheet'); openProfile('new'); }}>
                    <Icon name="plus" size="16px" />
                    添加宝宝
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* 导入导出 */}
          {isOpen('dataLayer') ? (
            <div className="layer-host" style={layerStyle('dataLayer')}>
            <DataLayer
              babies={babiesList}
              activeBabyId={baby?.id}
              backups={backups}
              onClose={() => closeLayer('dataLayer')}
              onDataChanged={async () => {
                await refresh();
              }}
              toast={toast}
            />
            </div>
          ) : null}

          {/* 里程碑：选择固定项目 */}
          {isOpen('msPickLayer') ? (
            <div className="layer" id="msPickLayer" style={layerStyle('msPickLayer')} onClick={backdropClick}>
              <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="msPickTitle">
                <div className="sheet-handle" />
                <div className="sheet-head">
                  <h3 id="msPickTitle">记录哪个里程碑？</h3>
                  <button type="button" className="icon-btn icon-btn--plain" aria-label="关闭" onClick={() => closeLayer('msPickLayer')}>
                    <Icon name="close" size="22px" />
                  </button>
                </div>
                <div className="sheet-body" id="msPickBody" style={{ maxHeight: '58vh', overflowY: 'auto' }}>
                  {!todoMs.length ? (
                    <div className="empty">
                      <span style={{ width: 140 }} aria-hidden="true">
                        <Art kind="balloon" />
                      </span>
                      <span className="empty__title">全部项目都记录过啦</span>
                      <span style={{ fontSize: '13.5px' }}>每个里程碑只能记录一次；需要新项目可在“管理项目”里添加。</span>
                    </div>
                  ) : (
                    <>
                      <p className="card-sub" style={{ marginBottom: 10 }}>
                        已记录的项目不会出现在这里，同一个里程碑对每个宝宝只能记一次。
                      </p>
                      <div className="pick-list od-stack" style={{ '--od-gap': '12px' } as CSSProperties}>
                        {pickGroups.map((age) => (
                          <div key={age} className="pick-group">
                            <div className="pick-group__label">
                              <Icon name="tag" size="14px" />
                              {age} · {pickMap[age].length} 项未记录
                            </div>
                            {pickMap[age].map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                className="pick-item"
                                onClick={() => {
                                  closeLayer('msPickLayer');
                                  openForm('milestone', null, m.id);
                                }}
                              >
                                <span className="pick-item__age">{m.age}</span>
                                <span className="od-fill">{m.title}</span>
                                <Icon name="chevron-right" size="16px" />
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {/* 里程碑：管理固定项目 */}
          {isOpen('msManageLayer') ? (
            <div className="layer-host" style={layerStyle('msManageLayer')}>
              <MsManageLayer baby={baby} onClose={() => closeLayer('msManageLayer')} onAdd={addMsItem} onEdit={editMsItem} onDelete={deleteMsItem} toast={toast} />
            </div>
          ) : null}

          {/* 审计日志（含日期 / 设备 / 操作 / 对象 / 来源筛选） */}
          {isOpen('auditLayer') ? (
            <div className="layer-host" style={layerStyle('auditLayer')}>
              <AuditLayer audit={audit} onClose={() => closeLayer('auditLayer')} />
            </div>
          ) : null}

          <ToastRegion toasts={toasts} fixed={false} />

          <div className="status-bar" aria-hidden="true">
            <span className="status-time">9:41</span>
            <span className="status-cutout-zone" />
            <span className="status-icons">
              <svg className="connectivity" viewBox="0 0 15 12">
                <path d="M1.5 10.5v-2m4 2v-4.5m4 4.5v-7m4 7v-9" />
              </svg>
              <svg className="wifi" viewBox="0 0 16 12">
                <path d="M1.5 4.7a9.2 9.2 0 0 1 13 0M4.2 7.3a5.4 5.4 0 0 1 7.6 0M6.9 10a1.55 1.55 0 0 1 2.2 0" />
              </svg>
              <svg className="battery" viewBox="0 0 20 11">
                <rect x=".75" y="1.25" width="16.5" height="8.5" rx="2" />
                <path d="M18.5 4v3M3.2 3.4h10.4v4.2H3.2z" fill="currentColor" stroke="none" />
              </svg>
            </span>
          </div>
          <div className="camera-dot" aria-hidden="true" />
          <div className="gesture-indicator" aria-hidden="true" />
        </section>
      </div>
    </div>
  );
}
