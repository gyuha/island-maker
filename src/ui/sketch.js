// 표지 그림: 섬 한 채를 크레용으로 그려 나간다. 선이 그려지는 만큼이 읽은 만큼이다
const I = '#2b3a4c', wave = (x, y) => `<path d="M${x} ${y}q8-7 15 0t15 0 15 0"/>`, cloud = (x, y, s) => `<path fill="#e6eef2" transform="translate(${x} ${y}) scale(${s})" d="M0 30c-6-14 14-20 20-12C24-4 58-4 62 16c16-8 30 6 22 14z"/>`;
const peak = (x, h, w) => `<path fill="#c3d3dd" d="M${x - w} 360C${x - w * .5} ${360 - h * .5} ${x - w * .22} ${360 - h} ${x} ${360 - h}S${x + w * .5} ${360 - h * .5} ${x + w} 360z"/>`;
const pine = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="#d9825f" d="M-4 0c6-24-8-34-2-62l9 2c-6 24 8 38 2 60z"/><path fill="#7fae74" d="M-34-58c4-14 22-18 34-12 14-8 36 0 34 12-14 8-54 8-68 0z"/><path fill="#8dba7e" d="M-26-82c2-14 18-20 28-14 10-6 26 0 24 14-12 6-40 6-52 0z"/><path d="M-18-62l4-4M6-62l4-5M-8-85l4-4M10-86l3-4"/></g>`;
const cherry = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="#b98263" d="M-4 0c2-20 0-30-2-40h12c-2 12-3 22 0 40z"/><path fill="#f7bfca" d="M-30-42c-12-8-8-26 6-26 2-16 26-20 34-8 14-4 26 10 18 22 6 12-8 20-18 14-10 8-28 8-40-2z"/><path d="M-14-56l4 3M4-66l4 3M14-50l4 3M-4-46l4 2"/></g>`;
export const SKETCH = `<svg viewBox="0 0 1100 640" preserveAspectRatio="xMidYMid slice" fill="none" stroke="${I}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<defs><filter id="crayon" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4.500" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.6 1.95"/><feComposite in="d" operator="in"/></filter></defs>
<g filter="url(#crayon)">
<circle class="fill" cx="812" cy="196" r="34" fill="#f08a72"/><circle class="fill" cx="300" cy="196" r="27" fill="#fffaf0"/>${cloud(170, 250, 1.1)}${cloud(890, 262, .9)}${cloud(500, 176, .7)}
<g class="fill">${peak(270, 92, 92)}${peak(405, 128, 104)}${peak(550, 168, 122)}${peak(700, 130, 104)}${peak(838, 94, 94)}</g>
<path class="fill" stroke="none" fill="#a9dbe5" d="M0 360H1100V548l-22 8-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-28 9-26-9-40 9z"/><path d="M0 360H1100"/>
${wave(70, 400)}${wave(190, 452)}${wave(880, 404)}${wave(960, 470)}${wave(120, 512)}${wave(800, 520)}${wave(690, 536)}
<path class="fill" fill="#f0d29a" d="M318 434c8-42 120-66 238-66s230 24 238 64c4 34-120 62-240 62s-242-26-236-60z"/><path class="fill" fill="#a9d08a" d="M352 424c14-32 112-50 206-50s190 18 204 48c-10 30-110 44-206 44s-196-12-204-42z"/>
${pine(384, 418, 1.18)}${pine(424, 402, .86)}${cherry(716, 416, 1.06)}
<path class="fill" fill="#fffaf0" d="M470 372h182v64H470z"/><path class="fill" fill="#cfd0cb" d="M460 436h202v12H460z"/><path class="fill" fill="#6f7f8f" d="M438 372c26-6 46-26 60-60h126c14 34 34 54 60 60-14 9-24 9-34 9H472c-10 0-20 0-34-9z"/><path d="M498 312c-4-9-13-10-17-4M624 312c4-9 13-10 17-4M516 316c-4 26-14 48-26 64M540 314c-2 28-7 50-13 67M561 313v68M582 314c2 28 7 50 13 67M606 316c4 26 14 48 26 64"/>
<path class="fill" fill="#c98d5a" d="M540 392h42v44h-42z"/><path d="M561 392v44M540 407h42M540 421h42M508 381v55M614 381v55"/><path class="fill" fill="#ffe08a" d="M482 392h17v20h-17zM623 392h17v20h-17z"/><path d="M490 392v20M482 402h17M631 392v20M623 402h17"/>
<path class="fill" fill="#ef6f5b" d="M526 388c-6 0-6 14 0 14s6-14 0-14zM596 388c-6 0-6 14 0 14s6-14 0-14z"/><path class="fill" fill="#f6e2bd" d="M548 448c-6 14 14 22-2 40h26c14-18-6-26 0-40z"/>
<path class="fill" fill="#c98d5a" d="M676 448c-7-14-5-24 0-30h14c5 6 7 16 0 30zM698 450c-5-10-4-18 0-22h11c4 4 5 12 0 22z"/><path d="M673 418h20M696 428h15"/><path d="M448 452v-32M440 420q10-10 18-2M440 420l-5 3"/>
<path class="fill" fill="#d9a06a" d="M330 476l-52 34 16 9 58-34z"/><path d="M316 485l13 10M303 494l14 10M290 502l12 9M282 512v16M296 519v14M344 490v14"/>
<path class="fill" fill="#c98d5a" d="M858 452c14 20 58 20 74 0-24 6-50 6-74 0z"/><path class="fill" fill="#fff3d6" d="M894 448c-2-30 0-48 2-58 18 12 26 32 24 54z"/><path d="M894 456v-70M898 404l14 4M898 420l21 4"/>
<path d="M640 230q7-7 12 0 6-7 12 0M690 252q5-5 9 0 5-5 9 0M410 238q6-6 10 0 6-6 10 0M650 306c-8-10 8-16 0-26s8-14 2-24"/></g></svg>`;
/** 선마다 길이를 재서 진행률로 그려 낸다 */
export function animateSketch(root) {
  const els = [...root.querySelectorAll('path,circle')].filter(e => e.closest('defs') === null), n = els.length; els.forEach(e => { const l = e.getTotalLength(); e.style.strokeDasharray = l; e.style.strokeDashoffset = l; e.style.fillOpacity = 0; e._l = l; });
  return k => els.forEach((e, i) => { const t = Math.max(0, Math.min(1, (k * 1.25 - i / n) * 5)); e.style.strokeDashoffset = e._l * (1 - t); e.style.fillOpacity = Math.max(0, t * 2 - 1); });
}
