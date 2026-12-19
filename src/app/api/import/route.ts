import { auditCtxFromRequest } from '@/lib/server/db';
import { fail, json, str } from '@/lib/server/http';
import { importData } from '@/lib/server/transfer';

export const dynamic = 'force-dynamic';

/** 导入导出 zip：multipart（file=zip 文件，strategy=skip|overwrite），导入前自动备份，按 id 合并 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw new Error('请先选择要导入的 zip 文件');
    if (file.size === 0) throw new Error('zip 文件为空');
    if (file.size > 200 * 1024 * 1024) throw new Error('zip 文件超过 200 MB 限制');
    if (!/\.zip$/i.test(file.name || '') && file.type !== 'application/zip' && file.type !== 'application/x-zip-compressed') {
      throw new Error('请选择 .zip 格式的数据包');
    }
    const strategy = str(form.get('strategy')) === 'overwrite' ? 'overwrite' : 'skip';
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = importData(bytes, strategy, auditCtxFromRequest(req), file.name || '');
    return json(result);
  } catch (e) {
    return fail(e);
  }
}
