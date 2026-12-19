'use client';

import { useRef, useState, type CSSProperties } from 'react';
import { Icon } from './Icon';
import { apiPost, apiPut, errMsg } from '@/lib/client-api';
import type { AiCaps, ApiSettings } from '@/lib/api-types';
import type { ToastKind } from '@/lib/data';

interface TestResult {
  result: { chat: { ok: boolean; message: string }; asr: { ok: boolean; message: string } };
  caps: AiCaps;
  settings: ApiSettings;
}

/**
 * DeepSeek API Key 设置（桌面 / 手机共用）：
 * 输入框 + 测试按钮；测试按钮右边显示 API 需要满足的功能——未测灰字，满足变绿，不满足变红。
 */
export function AiKeyField({
  settings,
  onChanged,
  toast,
  inputId,
}: {
  settings: ApiSettings;
  onChanged: (s: ApiSettings) => void;
  toast: (msg: string, kind?: ToastKind) => void;
  inputId?: string;
}) {
  const [value, setValue] = useState('');
  const [testing, setTesting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastMsg, setLastMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const id = inputId || 'aiKeyInput';

  const caps = dirty ? null : settings.aiCaps;
  const capState = (k: 'chat' | 'asr'): 'idle' | 'ok' | 'bad' => {
    if (!settings.aiKeySet || !caps) return 'idle';
    return caps[k] ? 'ok' : 'bad';
  };

  const runTest = async () => {
    const key = value.trim();
    if (!key && !settings.aiKeySet) {
      toast('请先填写 DeepSeek API Key', 'err');
      inputRef.current?.focus();
      return;
    }
    setTesting(true);
    setLastMsg('');
    try {
      const r = await apiPost<TestResult>('/api/settings/ai-test', key ? { apiKey: key } : {});
      onChanged(r.settings);
      setValue('');
      setDirty(false);
      const ok = r.result.chat.ok && r.result.asr.ok;
      if (!r.result.chat.ok) setLastMsg('对话解析：' + r.result.chat.message);
      else if (!r.result.asr.ok) setLastMsg('语音转文字：' + r.result.asr.message);
      toast(ok ? '测试通过：对话解析与语音转文字均可用' : '测试完成：有功能未通过，请查看测试结果', ok ? 'ok' : 'err');
    } catch (e) {
      const m = errMsg(e);
      setLastMsg(m);
      toast(m, 'err');
    } finally {
      setTesting(false);
    }
  };

  const clearKey = async () => {
    try {
      const r = await apiPut<{ settings: ApiSettings }>('/api/settings/ai-key', { apiKey: '' });
      onChanged(r.settings);
      setValue('');
      setDirty(false);
      setLastMsg('');
      toast('已清除 DeepSeek API Key', 'info');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const cap = (k: 'chat' | 'asr', label: string) => {
    const st = capState(k);
    return (
      <span className={'ai-cap ai-cap--' + st} data-cap={k} data-state={st}>
        {st === 'ok' ? <Icon name="check" size="13px" /> : st === 'bad' ? <Icon name="close" size="13px" /> : null}
        {label}
      </span>
    );
  };

  return (
    <div className="field">
      <label htmlFor={id}>DeepSeek API Key</label>
      <div className="ai-key-row">
        <input
          ref={inputRef}
          className="input"
          id={id}
          type="password"
          autoComplete="off"
          placeholder={settings.aiKeySet ? '已保存 ' + settings.aiKeyMasked + '（重新填写可更换）' : 'sk-••••••••••••'}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setDirty(e.target.value.trim() !== '');
            setLastMsg('');
          }}
        />
        <button type="button" className="btn btn--blue btn--sm" id={id + 'Test'} disabled={testing} onClick={runTest}>
          {testing ? (
            <span className="spin" style={{ display: 'inline-flex' }}>
              <Icon name="refresh" size="15px" />
            </span>
          ) : null}
          {testing ? '测试中…' : '测试'}
        </button>
        <div className="ai-caps" role="status" aria-live="polite" aria-label="API 需要满足的功能">
          {cap('chat', '对话解析')}
          {cap('asr', '语音转文字')}
        </div>
      </div>
      <span className="hint">
        用途：AI 帮记把语音转写文字整理成结构化草稿，以及语音转文字本身。Key 只保存在本机数据库，不会下发到浏览器或导出到数据包。
      </span>
      {!settings.aiKeySet ? <span className="ai-warn">尚未填写 API Key，AI 帮记与语音转文字暂不可用。</span> : null}
      {lastMsg ? (
        <span className="ai-test-msg ai-test-msg--err" role="status" style={{ '--od-gap': '4px' } as CSSProperties}>
          <Icon name="alert" size="14px" />
          <span>{lastMsg}</span>
        </span>
      ) : null}
      {settings.aiCaps && settings.aiCaps.message && !dirty && !lastMsg ? (
        <span className="ai-test-msg ai-test-msg--err">
          <Icon name="alert" size="14px" />
          <span>{settings.aiCaps.message}</span>
        </span>
      ) : null}
      {settings.aiKeySet ? (
        <div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={clearKey}>
            清除已保存的 Key
          </button>
        </div>
      ) : null}
    </div>
  );
}
