'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, Mascot } from '../Icon';
import { api, apiPost, errMsg } from '@/lib/client-api';
import { WavRecorder } from '@/lib/recorder';
import { TYPES, type RecType, type ToastKind } from '@/lib/data';

export interface AiDraft {
  key: string;
  type: RecType;
  time: string;
  title: string;
  detail: string;
  height?: number;
  weight?: number;
  sleep?: { start: string; end: string; kind: string; wakes: number };
  fields: { label: string; value: string }[];
}

interface AiLayerProps {
  aiKeySet: boolean;
  initialText: string;
  onTextChange: (text: string) => void;
  onClose: () => void;
  onGoSettings: () => void;
  /** 保存勾选的草稿；返回 true 表示保存成功（父级会关闭弹层） */
  onSaveDrafts: (drafts: AiDraft[], text: string) => Promise<boolean>;
  /** 解析失败后回退为备注保存（带入原话） */
  onFallback: (text: string) => void;
  toast: (msg: string, kind?: ToastKind) => void;
}

/**
 * 手机端 AI 帮记（全屏弹层）：
 * 点麦克风说话 → 上传录音转文字（DeepSeek ASR，音频不保存）→ 自动整理成草稿 → 逐条勾选确认保存。
 * 也可以直接打字 / 修改转写文字，停顿后自动重新整理。
 */
export function AiLayer({ aiKeySet, initialText, onTextChange, onClose, onGoSettings, onSaveDrafts, onFallback, toast }: AiLayerProps) {
  const [view, setView] = useState<'input' | 'fail'>('input');
  const [text, setTextState] = useState(initialText);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<AiDraft[] | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const recorderRef = useRef<WavRecorder | null>(null);
  const elapsedTimer = useRef<number | null>(null);
  const parseSeq = useRef(0);
  const lastParsed = useRef('');
  const alive = useRef(true);
  const textRef = useRef(text);
  textRef.current = text;
  const recordingRef = useRef(recording);
  recordingRef.current = recording;
  const transcribingRef = useRef(transcribing);
  transcribingRef.current = transcribing;

  const stopElapsed = () => {
    if (elapsedTimer.current !== null) {
      window.clearInterval(elapsedTimer.current);
      elapsedTimer.current = null;
    }
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopElapsed();
      recorderRef.current?.cancel();
      recorderRef.current = null;
    };
  }, []);

  const setText = (t: string) => {
    setTextState(t);
    textRef.current = t;
    onTextChange(t);
  };

  const parseNow = async (raw: string) => {
    const value = raw.trim();
    const seq = ++parseSeq.current;
    if (!value) {
      setDrafts(null);
      setSelected({});
      setParsing(false);
      setNotice(null);
      lastParsed.current = '';
      return;
    }
    setParsing(true);
    setError(null);
    setNotice(null);
    try {
      const r = await apiPost<{ drafts: AiDraft[] }>('/api/ai/parse', { text: value });
      if (!alive.current || seq !== parseSeq.current) return;
      const list = r.drafts || [];
      setDrafts(list);
      const sel: Record<string, boolean> = {};
      list.forEach((d) => {
        sel[d.key] = true;
      });
      setSelected(sel);
      lastParsed.current = value;
      if (!list.length) setNotice('没有从这段话里识别出可记录的内容（喂养 / 睡眠 / 拉便 / 身高体重 / 备注），可以换种说法再试试。');
    } catch (e) {
      if (!alive.current || seq !== parseSeq.current) return;
      setError(errMsg(e));
    } finally {
      if (alive.current && seq === parseSeq.current) setParsing(false);
    }
  };

  /* 文字改动后停顿 1.4 秒自动重新整理（不需要手动点“帮我整理”） */
  useEffect(() => {
    if (!aiKeySet || view !== 'input') return;
    if (recording || transcribing) return;
    const value = text.trim();
    if (!value) return;
    if (value === lastParsed.current) return;
    const t = window.setTimeout(() => {
      if (alive.current && !recordingRef.current && !transcribingRef.current && textRef.current.trim() !== lastParsed.current) {
        parseNow(textRef.current);
      }
    }, 1400);
    return () => window.clearTimeout(t);
  }, [text, recording, transcribing, view, aiKeySet]);

  /* ---------- 录音 ---------- */
  const stopRecording = async () => {
    const rec = recorderRef.current;
    if (!rec) return;
    recorderRef.current = null;
    stopElapsed();
    setRecording(false);
    setError(null);
    let blob: Blob;
    try {
      blob = await rec.stop();
    } catch (e) {
      setError(errMsg(e));
      return;
    }
    if (blob.size < 100) {
      setError('没有录到声音，请再试一次');
      return;
    }
    setTranscribing(true);
    setNotice('正在把语音转成文字…');
    try {
      const form = new FormData();
      form.append('file', blob, 'speech.wav');
      const r = await api<{ text: string }>('/api/ai/transcribe', { method: 'POST', body: form });
      if (!alive.current) return;
      setTranscribing(false);
      const t = (r.text || '').trim();
      if (!t) {
        setNotice(null);
        setError('没有识别到语音内容，请靠近麦克风再说一次');
        return;
      }
      setText(t);
      setNotice('已转成文字，正在自动整理成草稿，请先核对文字内容…');
      await parseNow(t);
    } catch (e) {
      if (!alive.current) return;
      setTranscribing(false);
      setNotice(null);
      setError(errMsg(e));
    }
  };

  const startRecording = async () => {
    if (!aiKeySet || recording || transcribing) return;
    setError(null);
    setNotice(null);
    try {
      const rec = new WavRecorder();
      rec.onAutoStop = () => {
        stopRecording();
      };
      await rec.start();
      if (!alive.current) {
        rec.cancel();
        return;
      }
      recorderRef.current = rec;
      setRecording(true);
      setElapsed(0);
      const startedAt = Date.now();
      stopElapsed();
      elapsedTimer.current = window.setInterval(() => {
        setElapsed(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);
    } catch (e) {
      const m = errMsg(e);
      setError(/NotAllowed|Permission|denied/i.test(m) ? '没有获得麦克风权限，请在浏览器设置里允许使用麦克风' : m);
    }
  };

  const toggleMic = () => {
    if (recording) stopRecording();
    else startRecording();
  };

  const resetInput = () => {
    if (recorderRef.current) {
      recorderRef.current.cancel();
      recorderRef.current = null;
    }
    stopElapsed();
    setRecording(false);
    setTranscribing(false);
    setParsing(false);
    parseSeq.current++;
    lastParsed.current = '';
    setDrafts(null);
    setSelected({});
    setError(null);
    setNotice(null);
    setText('');
    setView('input');
  };

  const chosen = drafts ? drafts.filter((d) => selected[d.key]) : [];

  const save = async () => {
    if (saving || !chosen.length) return;
    setSaving(true);
    const ok = await onSaveDrafts(chosen, textRef.current);
    if (!alive.current) return;
    if (!ok) setSaving(false);
  };

  /* ---------- 没有填写 API Key ---------- */
  if (!aiKeySet) {
    return (
      <div className="layer layer--full" id="aiLayer">
        <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="aiTitle">
          <div className="sheet-head" style={{ paddingTop: 6 }}>
            <button type="button" className="icon-btn icon-btn--plain" aria-label="关闭" onClick={onClose}>
              <Icon name="chevron-left" size="22px" />
            </button>
            <h3 id="aiTitle">AI 帮记</h3>
            <span className="badge badge--m" style={{ borderColor: 'var(--mint)', color: 'var(--mint-ink)' }}>
              不保存音频
            </span>
          </div>
          <div className="form-scroll">
            <div className="form-body" id="aiBody">
              <div className="card card--tint-y ai-nokey">
                <Mascot kind="bear" size={84} />
                <div className="ai-big-text" style={{ fontSize: 19 }}>
                  还没有填写 DeepSeek API Key
                </div>
                <p className="card-sub" style={{ maxWidth: '30ch' }}>
                  AI 帮记的语音转文字和文字整理都依赖 DeepSeek，Key 由你自己填写并保存在本机数据库中。填写并测试通过后即可使用。
                </p>
                <span className="badge badge--m">
                  <Icon name="lock" size="13px" /> 音频只用于转文字，不保存
                </span>
              </div>
            </div>
          </div>
          <div className="form-foot" id="aiFoot">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              关闭
            </button>
            <button type="button" className="btn btn--primary" id="aiGoSettings" onClick={onGoSettings}>
              <Icon name="settings" size="18px" />
              去设置填写 Key
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- 失败回退 ---------- */
  if (view === 'fail') {
    return (
      <div className="layer layer--full" id="aiLayer">
        <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="aiTitle">
          <div className="sheet-head" style={{ paddingTop: 6 }}>
            <button type="button" className="icon-btn icon-btn--plain" aria-label="关闭" onClick={onClose}>
              <Icon name="chevron-left" size="22px" />
            </button>
            <h3 id="aiTitle">AI 帮记</h3>
            <span className="badge badge--m" style={{ borderColor: 'var(--mint)', color: 'var(--mint-ink)' }}>
              不保存音频
            </span>
          </div>
          <div className="form-scroll">
            <div className="form-body" id="aiBody">
              <div className="ai-parse-box">
                <span aria-hidden="true">
                  <Mascot kind="bear" size={88} />
                </span>
                <div className="ai-big-text">AI 这次没看懂这段描述</div>
                <div className="card-sub" style={{ maxWidth: '30ch' }}>
                  可能是说法太口语，或者 AI 服务暂时不可用。不会丢内容：可以改成一条备注保存，或者重新说一次。
                </div>
                <div className="card card--flat" style={{ textAlign: 'left', fontSize: 13, color: 'var(--ink-2)' }}>
                  <b style={{ color: 'var(--ink)' }}>你的原话：</b>
                  {text}
                </div>
                <div className="inline-note inline-note--blue" style={{ textAlign: 'left' }}>
                  <span>
                    <Icon name="lock" size="16px" />
                  </span>
                  <span>音频没有保存；回退保存后，记录来源会标记为“手动”。</span>
                </div>
              </div>
            </div>
          </div>
          <div className="form-foot" id="aiFoot">
            <button type="button" className="btn" id="aiRetry" onClick={resetInput}>
              <Icon name="refresh" size="17px" />
              重新输入
            </button>
            <button type="button" className="btn btn--primary" id="aiFallback" onClick={() => onFallback(text)}>
              改为备注保存
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- 输入 / 整理 / 草稿 ---------- */
  const statusText = recording
    ? '正在听… 再点一次结束（' + Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0') + '）'
    : transcribing
      ? '正在把语音转成文字…'
      : '点麦克风开始说话，再点一次结束';

  let footLeft: ReactNode = (
    <button type="button" className="btn btn--ghost" onClick={resetInput}>
      重新输入
    </button>
  );
  let footRight: ReactNode = (
    <button type="button" className="btn btn--primary" id="aiSave" disabled={saving || !chosen.length} onClick={save}>
      {saving ? (
        <span className="spin" style={{ display: 'inline-flex' }}>
          <Icon name="refresh" size="18px" />
        </span>
      ) : (
        <Icon name="check" size="18px" />
      )}
      {saving ? '正在保存…' : chosen.length ? '确认保存 ' + chosen.length + ' 条' : '勾选要保存的草稿'}
    </button>
  );
  if (!drafts && !parsing && !transcribing && !recording) {
    footLeft = (
      <button type="button" className="btn btn--ghost" onClick={onClose}>
        取消
      </button>
    );
    footRight = (
      <button type="button" className="btn btn--primary" id="aiSave" disabled>
        <Icon name="check" size="18px" />
        请先说话或输入文字
      </button>
    );
  }

  return (
    <div className="layer layer--full" id="aiLayer">
      <div className="layer__panel" role="dialog" aria-modal="true" aria-labelledby="aiTitle">
        <div className="sheet-head" style={{ paddingTop: 6 }}>
          <button type="button" className="icon-btn icon-btn--plain" aria-label="关闭" onClick={onClose}>
            <Icon name="chevron-left" size="22px" />
          </button>
          <h3 id="aiTitle">AI 帮记</h3>
          <span className="badge badge--m" style={{ borderColor: 'var(--mint)', color: 'var(--mint-ink)' }}>
            不保存音频
          </span>
        </div>
        <div className="form-scroll">
          <div className="form-body" id="aiBody">
            <div className="ai-view">
              <div className="card card--tint-m" style={{ display: 'grid', gap: 10, justifyItems: 'center', textAlign: 'center', padding: '16px 14px' }}>
                <span aria-hidden="true">
                  <Mascot kind="bear" size={64} />
                </span>
                <div>
                  <div className="ai-big-text" style={{ fontSize: 18 }}>
                    说一句，自动整理成记录草稿
                  </div>
                  <div className="card-sub" style={{ marginTop: 4 }}>
                    比如：“下午三点喂了 120 毫升配方奶，睡了两小时小睡。”
                  </div>
                </div>
                <button
                  type="button"
                  className="ai-mic"
                  id="aiMic"
                  aria-pressed={recording}
                  aria-label={recording ? '结束语音输入' : '开始语音输入'}
                  disabled={transcribing}
                  onClick={toggleMic}
                >
                  <Icon name={recording ? 'check' : 'mic'} size="38px" />
                </button>
                <div className="card-sub" id="aiMicStatus" role="status" aria-live="polite">
                  {statusText}
                </div>
                <span className="badge badge--m" style={{ borderColor: 'var(--mint)', color: 'var(--mint-ink)' }}>
                  <Icon name="lock" size="13px" /> 不保存音频，只转成文字；转写后自动整理
                </span>
              </div>
              <div className="field">
                <label htmlFor="aiText">
                  转写文字（请先核对，可直接修改）
                  {transcribing ? <span className="card-sub"> · 识别中…</span> : null}
                </label>
                <textarea
                  className="textarea"
                  id="aiText"
                  placeholder="语音转写的文字会出现在这里；也可以直接打字，停顿一下会自动整理成草稿…"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setError(null);
                    setNotice(null);
                  }}
                />
                <span className="hint">
                  语音识别可能有错字，请先核对文字内容；修改文字后会自动重新整理，不需要手动点按钮。
                </span>
              </div>
              {notice ? (
                <div className="inline-note inline-note--mint" role="status" aria-live="polite">
                  <span>
                    <Icon name="sparkle" size="16px" />
                  </span>
                  <span>{notice}</span>
                </div>
              ) : null}
              {error ? (
                <div className="inline-note ai-error" role="alert">
                  <span>
                    <Icon name="alert" size="16px" />
                  </span>
                  <span>{error}</span>
                </div>
              ) : null}
              {parsing ? (
                <div className="ai-parse-inline" role="status" aria-live="polite">
                  <span className="thinking-pencil" aria-hidden="true" style={{ color: 'var(--ink)', display: 'inline-flex' }}>
                    <Icon name="pencil" size="26px" />
                  </span>
                  <span>正在整理成草稿…</span>
                </div>
              ) : null}
              {drafts && drafts.length ? (
                <div className="ai-drafts">
                  <div className="sec-head" style={{ margin: '4px 0 8px' }}>
                    <h3>核对草稿</h3>
                    <span className="badge badge--b">{chosen.length} / {drafts.length} 条将保存</span>
                  </div>
                  <p className="card-sub" style={{ marginBottom: 8 }}>
                    请核对上面的文字和下面的草稿；确认前不会写入任何数据。不想保存的可以取消勾选。
                  </p>
                  {drafts.map((d) => {
                    const m = TYPES[d.type] || TYPES.note;
                    const on = !!selected[d.key];
                    return (
                      <label key={d.key} className={'card ai-draft-item ai-draft-check' + (on ? '' : ' is-off')} data-draft={d.key}>
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(e) => setSelected((s) => ({ ...s, [d.key]: e.target.checked }))}
                          style={{ width: 18, height: 18, accentColor: 'var(--yellow)', flex: 'none' }}
                        />
                        <span className="ai-draft-check__body">
                          <span className="ai-draft-item__head">
                            <span className={'tl-card__ico tone-' + m.tone}>
                              <Icon name={m.icon} size="17px" />
                            </span>
                            {m.label} · {d.title}
                          </span>
                          <span className="ai-draft-item__fields">
                            {d.fields.map((f, i) => (
                              <span key={i}>
                                {f.label} {f.value}
                              </span>
                            ))}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                  <div className="inline-note">
                    <span>
                      <Icon name="lock" size="16px" />
                    </span>
                    <span>音频在转成文字后已被丢弃，不会保存；保存后这些记录的来源会标记为“AI 帮记”。</span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <div className="form-foot" id="aiFoot">
          {footLeft}
          {footRight}
        </div>
      </div>
    </div>
  );
}
