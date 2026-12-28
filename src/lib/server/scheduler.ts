import { maybeRunDailyBackup } from './backup';
import { cleanupOrphanMedia } from './db';

/* 进程内每日备份调度（单容器部署）：每分钟检查一次，03:00 之后当天首次运行时执行 */
const g = globalThis as unknown as { __bgScheduler?: ReturnType<typeof setInterval> | null };
const ORPHAN_GRACE_MS = 60 * 60 * 1000; /* 1 小时内刚上传、还没保存的图片不清理 */

function runCleanup(reason: string) {
  try {
    const r = cleanupOrphanMedia(ORPHAN_GRACE_MS);
    if (r.removedRows || r.removedFiles) {
      console.log(`[cleanup] ${reason}：清理未引用媒体 ${r.removedRows} 条、残留文件 ${r.removedFiles} 个，释放 ${(r.bytes / 1048576).toFixed(2)} MB`);
    }
  } catch (e) {
    console.error('[cleanup] 清理未引用媒体失败：', e);
  }
}

export function startScheduler() {
  if (g.__bgScheduler) return;
  let cleanedOnce = false;
  const tick = () => {
    try {
      const info = maybeRunDailyBackup();
      if (info) {
        console.log('[backup] 每日自动备份完成：' + info.name);
        runCleanup('每日备份后');
      }
    } catch (e) {
      console.error('[backup] 自动备份失败：', e);
    }
    if (!cleanedOnce) {
      cleanedOnce = true;
      runCleanup('启动');
    }
  };
  /* 启动后稍等再检查一次（补跑当天错过的备份） */
  setTimeout(tick, 8000);
  g.__bgScheduler = setInterval(tick, 60 * 1000);
  if (typeof g.__bgScheduler.unref === 'function') g.__bgScheduler.unref();
}
