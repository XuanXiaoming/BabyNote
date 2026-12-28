import { all, get, getDeviceName, getSetting, todayStr, type BabyRow } from './db';
import { listBackupFiles } from './backup';
import { ageTextOf, type AuditEntry, type MilestoneItem, type Rec, type ToothRecord, type VaccineItem } from '@/lib/data';

/* ============================================================
   数据库行 → 前端 DTO
   ============================================================ */

export function mediaUrl(id: string | null | undefined): string | null {
  return id ? '/api/media/' + id : null;
}

export interface ApiBaby {
  id: string;
  name: string;
  gender: string;
  bloodType: string;
  birthDate: string;
  avatarArt: 'bear' | 'rabbit';
  avatarMediaId: string | null;
  avatarUrl: string | null;
  ageText: string;
}

export function mapBaby(row: BabyRow, today = todayStr()): ApiBaby {
  return {
    id: row.id,
    name: row.name,
    gender: row.gender || '',
    bloodType: row.blood_type || '',
    birthDate: row.birth_date || '',
    /* 内置涂鸦头像不再手选：默认男宝（及未填）小熊、女宝小兔 */
    avatarArt: row.gender === '女' ? 'rabbit' : 'bear',
    avatarMediaId: row.avatar_media_id || null,
    avatarUrl: mediaUrl(row.avatar_media_id),
    ageText: ageTextOf(row.birth_date || '', today),
  };
}

export interface ApiMilestone extends MilestoneItem {
  photoId: string | null;
  photoOriginalId: string | null;
}

export function mapMilestone(r: Record<string, unknown>): ApiMilestone {
  return {
    id: String(r.id),
    seq: Number(r.seq),
    title: String(r.title),
    age: String(r.age),
    group: String(r.group_name || '社交行为'),
    recorded: !!Number(r.recorded),
    date: String(r.date || ''),
    time: String(r.time || ''),
    note: String(r.note || ''),
    media: (r.art as string) || null,
    photo: mediaUrl(r.photo_media_id as string | null),
    photoId: (r.photo_media_id as string) || null,
    photoOriginal: mediaUrl(r.photo_original_media_id as string | null),
    photoOriginalId: (r.photo_original_media_id as string) || null,
  };
}

export interface ApiRec extends Rec {
  photoId?: string | null;
  photoOriginalId?: string | null;
  height?: number | null;
  weight?: number | null;
}

export function mapRecord(r: Record<string, unknown>): ApiRec {
  return {
    id: String(r.id),
    type: String(r.type) as Rec['type'],
    date: String(r.date || ''),
    time: String(r.time || ''),
    title: String(r.title || ''),
    detail: String(r.detail || ''),
    media: (r.art as string) || null,
    photo: mediaUrl(r.photo_media_id as string | null),
    photoId: (r.photo_media_id as string) || null,
    photoOriginal: mediaUrl(r.photo_original_media_id as string | null),
    photoOriginalId: (r.photo_original_media_id as string) || null,
    itemId: (r.ref_id as string) || null,
    source: String(r.source || '手动'),
    height: r.height == null ? null : Number(r.height),
    weight: r.weight == null ? null : Number(r.weight),
    sleep: r.sleep_start && r.sleep_end ? { start: String(r.sleep_start), end: String(r.sleep_end), kind: String(r.sleep_kind || ''), wakes: Number(r.sleep_wakes || 0) } : null,
  };
}

export function mapTooth(r: Record<string, unknown>): ToothRecord {
  let idx: number[] = [];
  try {
    idx = JSON.parse(String(r.idx || '[]'));
  } catch {
    idx = [];
  }
  return { id: String(r.id), order: String(r.ord), idx, date: String(r.date || ''), time: String(r.time || ''), note: String(r.note || '') };
}

export function mapVaccine(r: Record<string, unknown>): VaccineItem {
  return {
    id: String(r.id),
    name: String(r.name),
    dose: String(r.dose || ''),
    note: String(r.note || ''),
    month: Number(r.month || 0),
    sort: Number(r.sort || 0),
    done: !!Number(r.done),
    doneDate: String(r.done_date || ''),
  };
}

export interface ApiDoc {
  id: string;
  babyId: string;
  title: string;
  mediaId: string;
  url: string;
  mime: string;
  ext: string;
  size: number;
  originalName: string;
  isImage: boolean;
  createdAt: string;
}

export function mapDoc(r: Record<string, unknown>): ApiDoc {
  const mediaId = String(r.media_id);
  let mime = r.mime === undefined || r.mime === null ? '' : String(r.mime);
  let ext = r.ext === undefined || r.ext === null ? '' : String(r.ext);
  let size = r.size === undefined || r.size === null ? 0 : Number(r.size) || 0;
  let originalName = r.original_name === undefined || r.original_name === null ? '' : String(r.original_name);
  if (r.mime === undefined) {
    const m = get<{ mime: string; ext: string; size: number; original_name: string }>(
      'SELECT mime, ext, size, original_name FROM media WHERE id = ?',
      [mediaId],
    );
    if (m) {
      mime = m.mime || '';
      ext = m.ext || '';
      size = m.size || 0;
      originalName = m.original_name || '';
    }
  }
  return {
    id: String(r.id),
    babyId: String(r.baby_id),
    title: String(r.title || ''),
    mediaId,
    url: mediaUrl(mediaId) as string,
    mime,
    ext,
    size,
    originalName,
    isImage: /^image\/(jpeg|png|webp|gif)$/i.test(mime),
    createdAt: String(r.created_at || ''),
  };
}

export function mapAuditRow(r: Record<string, unknown>): AuditEntry {
  return {
    deviceId: String(r.device_id || ''),
    device: String(r.device || ''),
    ip: String(r.ip || ''),
    time: String(r.time || ''),
    op: String(r.op || ''),
    object: String(r.object || ''),
    summary: String(r.summary || ''),
    source: String(r.source || '手动'),
  };
}

export interface BackupInfo {
  name: string;
  note: string;
  createdAt: string;
  size: number;
}

export function getSettingsPublic(deviceId = '') {
  const key = getSetting('ai_key', '');
  let caps: { chat: boolean; asr: boolean; message?: string; testedAt?: string } | null = null;
  try {
    const raw = getSetting('ai_caps', '');
    if (raw) caps = JSON.parse(raw);
  } catch {
    caps = null;
  }
  const masked = key ? key.slice(0, 3) + '••••' + key.slice(-4) : '';
  const parseOrder = (raw: string): string[] => {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter((x): x is string => typeof x === 'string' && /^[a-z]+$/.test(x)).slice(0, 20);
    } catch {
      /* ignore */
    }
    return [];
  };
  /* 设备名称按设备分别保存；未命名时返回空字符串，界面显示占位 / 「未命名设备」 */
  return {
    deviceName: deviceId ? getDeviceName(deviceId) : '',
    aiKeySet: !!key,
    aiKeyMasked: masked,
    aiCaps: caps,
    /* 统计小组件顺序保存在服务端 settings 表：换浏览器 / 清缓存 / 微信内置浏览器也能记住 */
    statsOrder: {
      desktop: parseOrder(getSetting('stats_order_desktop', '')),
      mobile: parseOrder(getSetting('stats_order_mobile', '')),
    },
  };
}

export function buildState(babyId?: string | null, deviceId = '') {
  const today = todayStr();
  const babyRows = all<Record<string, unknown>>('SELECT * FROM babies ORDER BY created_at ASC, rowid ASC');
  const babies = babyRows.map((r) => mapBaby(r as unknown as BabyRow, today));
  const current = babyId ? babies.find((b) => b.id === babyId) || babies[0] || null : babies[0] || null;
  let babyDetail = null;
  let records: ApiRec[] = [];
  if (current) {
    const row = babyRows.find((b) => b.id === current.id) as unknown as BabyRow;
    babyDetail = {
      ...current,
      createdAt: row.created_at,
      catalog: all('SELECT * FROM milestones WHERE baby_id = ? ORDER BY seq ASC, rowid ASC', [current.id]).map(mapMilestone),
      teethRecords: all('SELECT * FROM teeth_records WHERE baby_id = ? ORDER BY date ASC, time ASC, rowid ASC', [current.id]).map(mapTooth),
      vaccines: all('SELECT * FROM vaccines WHERE baby_id = ? ORDER BY sort ASC, rowid ASC', [current.id]).map(mapVaccine),
      docs: all('SELECT * FROM baby_docs WHERE baby_id = ? ORDER BY created_at ASC, rowid ASC', [current.id]).map(mapDoc),
    };
    records = all('SELECT * FROM records WHERE baby_id = ? ORDER BY date ASC, time ASC, rowid ASC', [current.id]).map(mapRecord);
  }
  const backups = listBackupFiles();
  return { today, nowTime: '', babies, baby: babyDetail, records, backups, settings: getSettingsPublic(deviceId) };
}

/** 审计日志中某个对象是否引用存在（供路由复用） */
export function entityExists(table: 'babies' | 'records' | 'milestones' | 'vaccines' | 'baby_docs' | 'teeth_records', id: string): boolean {
  const allow = ['babies', 'records', 'milestones', 'vaccines', 'baby_docs', 'teeth_records'];
  if (allow.indexOf(table) === -1) return false;
  return !!get('SELECT id FROM ' + table + ' WHERE id = ?', [id]);
}
