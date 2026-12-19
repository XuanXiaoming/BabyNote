import { requireAiKey, asrTranscribe } from '@/lib/server/ai';
import { fail, json } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/** 语音转文字：接收浏览器录制的 16k 单声道 WAV，在内存里转发给 DeepSeek ASR，不落盘、不保存音频 */
export async function POST(req: Request) {
  try {
    const key = requireAiKey();
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw new Error('没有收到音频数据');
    if (file.size === 0) throw new Error('录音内容为空，请重新录音');
    if (file.size > 8 * 1024 * 1024) throw new Error('录音文件超过 8 MB 限制，请缩短录音');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const text = await asrTranscribe(key, bytes, 'speech.wav');
    return json({ text });
  } catch (e) {
    return fail(e);
  }
}
