import { auditCtxFromRequest, writeAudit } from '@/lib/server/db';
import { fail } from '@/lib/server/http';
import { buildExportData } from '@/lib/server/transfer';

export const dynamic = 'force-dynamic';

/** 导出 zip：scope=all 导出全部宝宝；scope=<宝宝id> 只导出该宝宝 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const scope = url.searchParams.get('scope') || 'all';
    const { fileName, bytes, manifest } = buildExportData(scope);
    const counts = (manifest.counts || {}) as Record<string, number>;
    writeAudit(
      auditCtxFromRequest(req),
      '导出',
      '数据包',
      `导出 zip（${manifest.scopeName}：${counts.records || 0} 条记录、${counts.media || 0} 个媒体、manifest）`,
      '手动',
    );
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="export.zip"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    return fail(e);
  }
}
