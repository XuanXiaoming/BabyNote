import { maybeRunDailyBackup } from './backup';

/* 进程内每日备份调度（单容器部署）：每分钟检查一次，03:00 之后当天首次运行时执行 */
const g = globalThis as unknown as { __bgScheduler?: ReturnType<typeof setInterval> | null };

export function startScheduler() {
  if (g.__bgScheduler) return;
  const tick = () => {
    try {
      const info = maybeRunDailyBackup();
      if (info) console.log('[backup] 每日自动备份完成：' + info.name);
    } catch (e) {
      console.error('[backup] 自动备份失败：', e);
    }
  };
  /* 启动后稍等再检查一次（补跑当天错过的备份） */
  setTimeout(tick, 8000);
  g.__bgScheduler = setInterval(tick, 60 * 1000);
  if (typeof g.__bgScheduler.unref === 'function') g.__bgScheduler.unref();
}
