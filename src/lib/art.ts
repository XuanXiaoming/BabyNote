/* 宝宝成长记 · 吉祥物（小熊 / 小兔）与本地手绘示例插画（SVG 内部标记，由 <Mascot>/<Art> 渲染） */

export type MascotKind = 'bear' | 'rabbit';

const MASCOT_COMMON = 'stroke="var(--art-ink)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';

/** 吉祥物 SVG 内部标记（小熊 / 小兔，中性手绘铅笔描边） */
export function mascotInner(kind: MascotKind): string {
  const common = MASCOT_COMMON;
  if (kind === 'rabbit') {
    return (
      '<ellipse cx="40" cy="30" rx="10" ry="24" fill="var(--art-cream)" ' + common + ' transform="rotate(-10 40 30)"/>' +
      '<ellipse cx="80" cy="30" rx="10" ry="24" fill="var(--art-cream)" ' + common + ' transform="rotate(10 80 30)"/>' +
      '<ellipse cx="40" cy="32" rx="4" ry="14" fill="var(--art-p)" opacity=".7"/>' +
      '<ellipse cx="80" cy="32" rx="4" ry="14" fill="var(--art-p)" opacity=".7"/>' +
      '<ellipse cx="60" cy="76" rx="34" ry="31" fill="var(--art-cream)" ' + common + ' transform="rotate(-2 60 76)"/>' +
      '<circle cx="47" cy="72" r="3.4" fill="var(--art-ink)"/><circle cx="73" cy="72" r="3.4" fill="var(--art-ink)"/>' +
      '<path d="M55 82c2.2 2.6 7.8 2.6 10 0" fill="none" ' + common + '/>' +
      '<ellipse cx="60" cy="79" rx="3.2" ry="2.3" fill="var(--art-p)" ' + common + ' stroke-width="1.8"/>' +
      '<circle cx="38" cy="83" r="5" fill="var(--art-p)" opacity=".55"/><circle cx="82" cy="83" r="5" fill="var(--art-p)" opacity=".55"/>' +
      '<path d="M28 78c-4 0-6-1-6-1M92 78c4 0 6-1 6-1" fill="none" ' + common + ' stroke-width="1.8"/>'
    );
  }
  return (
    '<circle cx="34" cy="38" r="13" fill="var(--art-cream)" ' + common + '/>' +
    '<circle cx="86" cy="38" r="13" fill="var(--art-cream)" ' + common + '/>' +
    '<circle cx="34" cy="38" r="6" fill="var(--art-y)" ' + common + ' stroke-width="1.8"/>' +
    '<circle cx="86" cy="38" r="6" fill="var(--art-y)" ' + common + ' stroke-width="1.8"/>' +
    '<ellipse cx="60" cy="72" rx="36" ry="33" fill="var(--art-cream)" ' + common + ' transform="rotate(1.5 60 72)"/>' +
    '<circle cx="46" cy="68" r="3.6" fill="var(--art-ink)"/><circle cx="74" cy="68" r="3.6" fill="var(--art-ink)"/>' +
    '<ellipse cx="60" cy="80" rx="15" ry="11.5" fill="var(--art-y)" opacity=".55"/>' +
    '<ellipse cx="60" cy="77" rx="4" ry="3" fill="var(--art-ink)"/>' +
    '<path d="M55 83c1.8 2.8 8.2 2.8 10 0" fill="none" ' + common + '/>' +
    '<circle cx="35" cy="79" r="5.5" fill="var(--art-p)" opacity=".6"/><circle cx="85" cy="79" r="5.5" fill="var(--art-p)" opacity=".6"/>'
  );
}

export const ART_LABELS: Record<string, string> = {
  milk: '奶瓶与星星插画',
  sleep: '月亮与小熊睡觉插画',
  tooth: '第一颗小牙插画',
  step: '小脚印与终点旗插画',
  cake: '生日蛋糕插画',
  park: '草地风筝插画',
  photo: '小熊拿相机插画',
  note: '便签与铅笔插画',
  smile: '小熊笑脸与爱心插画',
  play: '积木插画',
  balloon: '气球插画',
  empty: '小熊趴在空纸箱上插画',
};

/** 手绘示例插画 SVG 内部标记（本地 SVG，替代真实婴儿照片） */
export function artInner(kind: string): string {
  const ink = 'stroke="var(--art-ink)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"';
  const thin = 'stroke="var(--art-ink)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
  const scenes: Record<string, string> = {
    milk:
      '<rect x="150" y="70" width="100" height="170" rx="24" fill="var(--art-cream)" ' + ink + '/>' +
      '<rect x="168" y="34" width="64" height="38" rx="14" fill="var(--art-y)" ' + ink + '/>' +
      '<path d="M172 130h56v78h-56z" fill="var(--art-b)" ' + thin + '/>' +
      '<path d="M186 168c4-10 14-10 18 0s14 10 18 0" fill="none" ' + thin + '/>' +
      '<path d="M86 92l10 14M74 132l16 3M80 178l14-8" ' + thin + '/>' +
      '<path d="M296 78c1.4 11 7 16.6 18 18-11 1.4-16.6 7-18 18-1.4-11-7-16.6-18-18 11-1.4 16.6-7 18-18Z" fill="var(--art-y)" ' + thin + '/>' +
      '<path d="M318 160c.9 7 4.4 10.6 11.4 11.4-7 .8-10.5 4.4-11.4 11.4-.9-7-4.4-10.6-11.4-11.4 7-.8 10.5-4.4 11.4-11.4Z" fill="var(--art-m)" ' + thin + '/>' +
      '<path d="M60 232c30-10 60 8 90 0s60-8 90 2 60 6 100-2" fill="none" ' + thin + ' opacity=".45"/>',
    sleep:
      '<circle cx="292" cy="84" r="46" fill="var(--art-y)" ' + ink + '/>' +
      '<path d="M276 58a30 30 0 0 0 32 50 36 36 0 0 1-32-50Z" fill="var(--art-cream)" ' + thin + '/>' +
      '<ellipse cx="160" cy="204" rx="86" ry="52" fill="var(--art-b)" ' + ink + '/>' +
      '<circle cx="104" cy="152" r="24" fill="var(--art-cream)" ' + ink + '/>' +
      '<circle cx="152" cy="134" r="26" fill="var(--art-cream)" ' + ink + '/>' +
      '<ellipse cx="132" cy="162" rx="44" ry="34" fill="var(--art-cream)" ' + ink + '/>' +
      '<path d="M116 160c3 3 6 3 9 0M140 160c3 3 6 3 9 0" fill="none" ' + thin + '/>' +
      '<ellipse cx="132" cy="171" rx="5" ry="3.6" fill="var(--art-ink)"/>' +
      '<path d="M222 112h30l-18 22h28M262 76h20l-12 15h19" fill="none" ' + thin + '/>' +
      '<path d="M64 250h272" ' + thin + ' opacity=".4"/>' +
      '<circle cx="70" cy="84" r="4" fill="var(--art-ink)" opacity=".5"/><circle cx="96" cy="62" r="3" fill="var(--art-ink)" opacity=".4"/>',
    tooth:
      '<path d="M200 62c14 0 24 8 44 8s30-8 44-8c22 0 34 18 31 42-3 25-15 45-21 72-5 23-10 40-21 40-13 0-13-25-19-48-3-12-5-19-14-19s-11 7-14 19c-6 23-6 48-19 48-11 0-16-17-21-40-6-27-18-47-21-72-3-24 9-42 31-42Z" fill="var(--art-cream)" ' + ink + '/>' +
      '<circle cx="176" cy="138" r="6.5" fill="var(--art-ink)"/><circle cx="224" cy="138" r="6.5" fill="var(--art-ink)"/>' +
      '<path d="M178 162c12 14 32 14 44 0" fill="none" ' + ink + '/>' +
      '<circle cx="158" cy="158" r="8" fill="var(--art-p)" opacity=".6"/><circle cx="242" cy="158" r="8" fill="var(--art-p)" opacity=".6"/>' +
      '<path d="M92 88c1.6 12 8 18.4 20 20-12 1.6-18.4 8-20 20-1.6-12-8-18.4-20-20 12-1.6 18.4-8 20-20Z" fill="var(--art-y)" ' + thin + '/>' +
      '<path d="M312 170c1.2 9 6 13.8 15 15-9 1.2-13.8 6-15 15-1.2-9-6-13.8-15-15 9-1.2 13.8-6 15-15Z" fill="var(--art-m)" ' + thin + '/>',
    step:
      '<circle cx="84" cy="70" r="30" fill="var(--art-y)" ' + ink + '/>' +
      '<path d="M84 40v-14M84 114v-14M54 70H40M128 70h-14M63 49l-10-10M105 91l10 10M105 49l10-10M63 91l-10 10" ' + thin + '/>' +
      '<path d="M40 238c40-26 90-24 130-8s100 12 190-10v50H40z" fill="var(--art-m)" ' + ink + '/>' +
      '<ellipse cx="128" cy="186" rx="20" ry="28" fill="var(--art-cream)" ' + ink + ' transform="rotate(-14 128 186)"/>' +
      '<ellipse cx="112" cy="152" rx="8" ry="6" fill="var(--art-cream)" ' + thin + '/><ellipse cx="122" cy="143" rx="8" ry="6" fill="var(--art-cream)" ' + thin + '/><ellipse cx="134" cy="138" rx="8" ry="6" fill="var(--art-cream)" ' + thin + '/>' +
      '<ellipse cx="196" cy="164" rx="20" ry="28" fill="var(--art-cream)" ' + ink + ' transform="rotate(8 196 164)"/>' +
      '<ellipse cx="188" cy="128" rx="8" ry="6" fill="var(--art-cream)" ' + thin + '/><ellipse cx="200" cy="122" rx="8" ry="6" fill="var(--art-cream)" ' + thin + '/><ellipse cx="212" cy="122" rx="8" ry="6" fill="var(--art-cream)" ' + thin + '/>' +
      '<path d="M304 220V96" ' + ink + '/><path d="M304 98c26-10 42 6 58-4v40c-16 10-32-6-58 4z" fill="var(--art-p)" ' + ink + '/>' +
      '<path d="M64 218c30 8 58 6 84-2M220 206c26 8 50 6 70-4" fill="none" ' + thin + ' opacity=".5"/>',
    cake:
      '<rect x="112" y="168" width="176" height="72" rx="14" fill="var(--art-y)" ' + ink + '/>' +
      '<path d="M112 190c20 14 36-10 58 2s38-12 60 0 38-10 58 2v-16a10 10 0 0 0-10-10H122a10 10 0 0 0-10 10z" fill="var(--art-cream)" ' + thin + '/>' +
      '<rect x="144" y="128" width="112" height="44" rx="12" fill="var(--art-p)" ' + ink + '/>' +
      '<rect x="190" y="88" width="20" height="42" rx="6" fill="var(--art-b)" ' + ink + '/>' +
      '<path d="M200 58c8 10 8 18 0 24-8-6-8-14 0-24Z" fill="var(--art-y)" ' + thin + '/>' +
      '<circle cx="200" cy="112" r="5" fill="var(--art-cream)" ' + thin + '/>' +
      '<path d="M74 104c1.6 12 8 18.4 20 20-12 1.6-18.4 8-20 20-1.6-12-8-18.4-20-20 12-1.6 18.4-8 20-20Z" fill="var(--art-m)" ' + thin + '/>' +
      '<path d="M320 92l8 12M328 150l-12 6M70 210l14-4" ' + thin + '/>' +
      '<path d="M62 252h276" ' + thin + ' opacity=".4"/>',
    park:
      '<circle cx="320" cy="72" r="34" fill="var(--art-y)" ' + ink + '/>' +
      '<path d="M60 120c14-18 42-18 54 0 10-14 34-12 40 2h-98c0-1 1-2 4-2Z" fill="var(--art-cream)" ' + thin + '/>' +
      '<path d="M40 250c40-50 90-66 140-40s120 24 180-24v70H40z" fill="var(--art-m)" ' + ink + '/>' +
      '<path d="M210 190 286 96l44 54z" fill="var(--art-p)" ' + ink + '/>' +
      '<path d="M286 96 330 150M286 96l-4 94M286 96c22 10 40 26 44 54" fill="none" ' + thin + '/>' +
      '<path d="M286 190c-14 22-26 34-40 44 18 2 32-4 44-18 10 16 26 22 44 20-16-12-28-26-40-46" fill="none" ' + thin + '/>' +
      '<circle cx="120" cy="222" r="7" fill="var(--art-y)" ' + thin + '/><circle cx="152" cy="236" r="6" fill="var(--art-cream)" ' + thin + '/><circle cx="92" cy="240" r="5" fill="var(--art-p)" ' + thin + '/>',
    photo:
      '<rect x="92" y="82" width="216" height="150" rx="22" fill="var(--art-cream)" ' + ink + '/>' +
      '<rect x="112" y="62" width="66" height="34" rx="10" fill="var(--art-b)" ' + ink + '/>' +
      '<circle cx="200" cy="160" r="46" fill="var(--art-b)" ' + ink + '/>' +
      '<circle cx="200" cy="160" r="26" fill="var(--art-cream)" ' + ink + '/>' +
      '<circle cx="200" cy="160" r="12" fill="var(--art-ink)" opacity=".8"/>' +
      '<circle cx="272" cy="110" r="9" fill="var(--art-y)" ' + thin + '/>' +
      '<path d="M64 98c1.4 10 6.6 15.2 16.6 16.6C70.6 116 65.4 121.2 64 131.2 62.6 121.2 57.4 116 47.4 114.6 57.4 113.2 62.6 108 64 98Z" fill="var(--art-y)" ' + thin + '/>' +
      '<path d="M334 206c1 7 4.6 10.6 11.6 11.6-7 1-10.6 4.6-11.6 11.6-1-7-4.6-10.6-11.6-11.6 7-1 10.6-4.6 11.6-11.6Z" fill="var(--art-p)" ' + thin + '/>' +
      '<circle cx="140" cy="252" r="14" fill="var(--art-cream)" ' + ink + '/><circle cx="260" cy="252" r="14" fill="var(--art-cream)" ' + ink + '/>',
    note:
      '<rect x="104" y="56" width="176" height="192" rx="14" fill="var(--art-cream)" ' + ink + ' transform="rotate(-3 192 152)"/>' +
      '<path d="M136 104h96M136 136h110M136 168h84M136 200h64" ' + thin + '/>' +
      '<path d="M288 80l22 22-92 96-30 8 8-30z" fill="var(--art-y)" ' + ink + '/>' +
      '<path d="M278 92l22 22M188 206l22-22" ' + thin + '/>' +
      '<rect x="286" y="214" width="64" height="22" rx="6" fill="var(--art-m)" ' + ink + ' transform="rotate(6 318 225)"/>',
    smile:
      '<circle cx="200" cy="150" r="76" fill="var(--art-cream)" ' + ink + '/>' +
      '<circle cx="148" cy="96" r="22" fill="var(--art-cream)" ' + ink + '/><circle cx="252" cy="96" r="22" fill="var(--art-cream)" ' + ink + '/>' +
      '<circle cx="176" cy="138" r="6" fill="var(--art-ink)"/><circle cx="224" cy="138" r="6" fill="var(--art-ink)"/>' +
      '<path d="M170 166c14 18 46 18 60 0" fill="none" ' + ink + '/>' +
      '<circle cx="152" cy="160" r="10" fill="var(--art-p)" opacity=".6"/><circle cx="248" cy="160" r="10" fill="var(--art-p)" opacity=".6"/>' +
      '<path d="M86 84c8-14 26-14 32 0 6-10 24-8 28 2-4 16-24 24-30 28-6-6-24-14-30-30Z" fill="var(--art-p)" ' + thin + '/>' +
      '<path d="M284 82c8-14 26-14 32 0 6-10 24-8 28 2-4 16-24 24-30 28-6-6-24-14-30-30Z" fill="var(--art-y)" ' + thin + '/>' +
      '<path d="M88 236c12-10 22-10 34 0s22 10 34 0M244 236c12-10 22-10 34 0s22 10 34 0" fill="none" ' + thin + ' opacity=".45"/>',
    play:
      '<rect x="84" y="176" width="78" height="72" rx="10" fill="var(--art-y)" ' + ink + '/>' +
      '<rect x="176" y="176" width="78" height="72" rx="10" fill="var(--art-b)" ' + ink + '/>' +
      '<rect x="130" y="94" width="78" height="72" rx="10" fill="var(--art-m)" ' + ink + '/>' +
      '<path d="M156 130h26M169 117v26" ' + thin + '/>' +
      '<rect x="268" y="118" width="64" height="130" rx="10" fill="var(--art-p)" ' + ink + '/>' +
      '<path d="M282 156h36M282 184h36" ' + thin + '/>' +
      '<path d="M52 252h296" ' + thin + ' opacity=".45"/>' +
      '<path d="M60 74c1.4 10 6.6 15.2 16.6 16.6C66.6 92 61.4 97.2 60 107.2 58.6 97.2 53.4 92 43.4 90.6 53.4 89.2 58.6 84 60 74Z" fill="var(--art-y)" ' + thin + '/>',
    balloon:
      '<path d="M126 178c-6 22-14 38-10 58M226 178c6 22 14 38 10 58M318 150c2 24 6 40 2 60" fill="none" ' + thin + '/>' +
      '<ellipse cx="122" cy="108" rx="54" ry="64" fill="var(--art-p)" ' + ink + '/><path d="M104 164l18 14 18-14" fill="none" ' + thin + '/>' +
      '<ellipse cx="230" cy="112" rx="52" ry="62" fill="var(--art-y)" ' + ink + '/><path d="M212 166l18 14 18-14" fill="none" ' + thin + '/>' +
      '<ellipse cx="322" cy="88" rx="40" ry="48" fill="var(--art-b)" ' + ink + '/><path d="M308 130l14 10 14-10" fill="none" ' + thin + '/>' +
      '<path d="M88 78c14-14 30-14 42-4M204 82c12-12 28-12 38-4" fill="none" stroke="var(--art-cream)" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M70 246c40-10 80 8 120 0s90-6 140 2" fill="none" ' + thin + ' opacity=".4"/>',
    empty:
      '<rect x="104" y="128" width="192" height="108" rx="14" fill="var(--art-y)" ' + ink + '/>' +
      '<path d="M104 150 200 128l96 22-50 28h-92z" fill="var(--art-cream)" ' + thin + '/>' +
      '<path d="M200 180v56" ' + thin + '/>' +
      '<circle cx="182" cy="102" r="24" fill="var(--art-cream)" ' + ink + '/><circle cx="218" cy="102" r="24" fill="var(--art-cream)" ' + ink + '/>' +
      '<path d="M160 92a40 36 0 0 1 80 0" fill="none" ' + ink + '/>' +
      '<circle cx="184" cy="100" r="3.4" fill="var(--art-ink)"/><circle cx="216" cy="100" r="3.4" fill="var(--art-ink)"/>' +
      '<path d="M192 112c4 4 12 4 16 0" fill="none" ' + thin + '/>' +
      '<path d="M84 210c-10 8-10 20 0 28M316 210c10 8 10 20 0 28" fill="none" ' + thin + '/>',
  };
  return (
    '<rect width="400" height="300" fill="var(--art-bg)"/>' +
    '<path d="M0 284c40-8 80 6 130-2s110-8 160 0 70 6 110-2" fill="none" stroke="var(--art-soft)" stroke-width="3"/>' +
    (scenes[kind] || scenes.smile)
  );
}
