import { auditCtxFromRequest, get, removeMediaIfOrphan, run, stampStr, tx, writeAudit, todayStr, type BabyRow } from '@/lib/server/db';
import { fail, json, readJson, str } from '@/lib/server/http';
import { mapBaby, mediaUrl } from '@/lib/server/state';

export const dynamic = 'force-dynamic';

/** 更新宝宝档案字段（昵称 / 性别 / 出生日期 / 血型 / 头像） */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<BabyRow>('SELECT * FROM babies WHERE id = ?', [id]);
    if (!row) throw new Error('宝宝档案不存在');
    const body = await readJson(req);
    const next = { ...row };
    const changes: string[] = [];
    if (body.name !== undefined) {
      const name = str(body.name).trim();
      if (!name) throw new Error('请填写宝宝昵称');
      if (name.length > 20) throw new Error('宝宝昵称不能超过 20 个字');
      if (name !== row.name) changes.push('昵称改为「' + name + '」');
      next.name = name;
    }
    if (body.gender !== undefined) {
      const g = str(body.gender);
      if (['', '男', '女'].indexOf(g) === -1) throw new Error('性别只能是 男 / 女 / 不填');
      if (g !== row.gender) changes.push('性别改为「' + (g || '不填') + '」');
      next.gender = g;
    }
    if (body.bloodType !== undefined) {
      const b = str(body.bloodType);
      if (['', 'A', 'B', 'AB', 'O', '未知'].indexOf(b) === -1) throw new Error('血型不合法');
      if (b !== row.blood_type) changes.push('血型改为「' + (b || '未知') + '」');
      next.blood_type = b;
    }
    if (body.birthDate !== undefined) {
      const d = str(body.birthDate).trim();
      if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('出生日期格式不正确');
      if (d && d > todayStr()) throw new Error('出生日期不能晚于今天');
      if (d !== row.birth_date) changes.push('出生日期改为「' + (d || '未填') + '」');
      next.birth_date = d;
    }
    /* 内置涂鸦头像不再手选：随性别自动切换（男 / 未填 = 小熊，女 = 小兔） */
    next.avatar_art = next.gender === '女' ? 'rabbit' : 'bear';
    let oldAvatarMedia: string | null = null;
    if (body.avatarMediaId !== undefined) {
      const m = body.avatarMediaId === null ? null : str(body.avatarMediaId) || null;
      if (m && !get('SELECT id FROM media WHERE id = ?', [m])) throw new Error('头像图片不存在，请重新上传');
      if (m !== row.avatar_media_id) {
        changes.push(m ? '更换了头像照片' : '移除了头像照片');
        oldAvatarMedia = row.avatar_media_id;
      }
      next.avatar_media_id = m;
    }
    next.updated_at = stampStr();
    tx(() => {
      run(
        'UPDATE babies SET name = ?, gender = ?, blood_type = ?, birth_date = ?, avatar_art = ?, avatar_media_id = ?, updated_at = ? WHERE id = ?',
        [next.name, next.gender, next.blood_type, next.birth_date, next.avatar_art, next.avatar_media_id, next.updated_at, id],
      );
    });
    if (oldAvatarMedia && oldAvatarMedia !== next.avatar_media_id) removeMediaIfOrphan(oldAvatarMedia);
    if (changes.length) writeAudit(auditCtxFromRequest(req), '修改', '宝宝档案', row.name + '：' + changes.join('、'), '手动');
    return json({ baby: mapBaby(next, todayStr()) });
  } catch (e) {
    return fail(e);
  }
}

/** 删除宝宝：级联删除其记录、里程碑、出牙、疫苗、档案图片与头像文件，并写审计 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = get<BabyRow>('SELECT * FROM babies WHERE id = ?', [id]);
    if (!row) throw new Error('宝宝档案不存在');
    const mediaIds = new Set<string>();
    const add = (v: unknown) => {
      if (v) mediaIds.add(String(v));
    };
    add(row.avatar_media_id);
    get<{ avatar_media_id: string }>('SELECT avatar_media_id FROM babies WHERE id = ?', [id]);
    for (const r of get_all<{ media_id: string }>('SELECT media_id FROM baby_docs WHERE baby_id = ?', [id])) add(r.media_id);
    for (const r of get_all<{ photo_media_id: string | null; photo_original_media_id: string | null }>('SELECT photo_media_id, photo_original_media_id FROM milestones WHERE baby_id = ?', [id])) {
      add(r.photo_media_id);
      add(r.photo_original_media_id);
    }
    for (const r of get_all<{ photo_media_id: string | null; photo_original_media_id: string | null }>('SELECT photo_media_id, photo_original_media_id FROM records WHERE baby_id = ?', [id])) {
      add(r.photo_media_id);
      add(r.photo_original_media_id);
    }
    tx(() => {
      run('DELETE FROM records WHERE baby_id = ?', [id]);
      run('DELETE FROM teeth_records WHERE baby_id = ?', [id]);
      run('DELETE FROM vaccines WHERE baby_id = ?', [id]);
      run('DELETE FROM milestones WHERE baby_id = ?', [id]);
      run('DELETE FROM baby_docs WHERE baby_id = ?', [id]);
      run('DELETE FROM babies WHERE id = ?', [id]);
    });
    mediaIds.forEach((m) => removeMediaIfOrphan(m));
    writeAudit(auditCtxFromRequest(req), '删除', '宝宝', '删除宝宝「' + row.name + '」及其全部记录、里程碑、疫苗与图片', '手动');
    return json({ ok: true, deletedMedia: mediaIds.size });
  } catch (e) {
    return fail(e);
  }
}

import { all as get_all } from '@/lib/server/db';
