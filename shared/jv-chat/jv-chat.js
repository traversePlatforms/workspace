/* J.A.R.V.I.S. chat for the Peak desk and the post calendar (2026-11-21, TASKS JV-APPS; Matthew: "everyone has access to a version of Jarvis
   they can use to make changes that they need"). The Sixfold field app's chat (helpFab / helpChat in summit index.html) as one file both
   pages load: a round blue button on every screen, a chat window (full screen on a phone) with the latest conversation, photos (up to 4,
   shrunk to 1600 px JPEG here), one voice note a message (up to 2 minutes), PDFs and photos opened from a reply, Refresh now under a reply
   that changed something, Earlier (past chats inside the chat), Clear (closes the conversation). 14 Dec 2026: it looks like Matthew's own
   J.A.R.V.I.S. in every app (always dark, his globe and wordmark), and closed it is his floating globe.
   Each app gives it its own calls:
     JVChat.mount({ call(action, body) -> Promise<json> (no body = GET), fileUrl(id, name), me() -> name, dark() -> bool, ctx() -> {...},
                    seenKey, greeting, offsetPhone (px above the bottom on a phone), app (the app's own name for the status line, or a function
                    giving it; default: the page's application-name or title), fonts (the fonts' folder; default /jv-help-5e1c2a/fonts/),
                    chips (quick buttons: an array, or a function of {role, mode, brief} giving one; each 'text' sends it, {label, send} sends
                    send, {label, fill} puts fill in the box to finish), brief (the sign-in brief: an action name for call(), or a function
                    giving a Promise of {lines: [...], tag, role, mode}), memory (false: no "remembers your earlier chats" line; 15 Dec 2026) })
   Server side: the app's actions jvlist / jvsend / jvclose / jvfile (shared/jv-chat/jv-lib.php). Opens itself on #jarvis or #jarvis/<id>.
   The host keeps .js files cached for a year: the Posts deploy and the Emails page stamp this file's address themselves; the Peak pages and the
   Hiring desk load it as jv-chat.js?v=<date>, so bump that date in their index.html files whenever this file changes. */
(function () {
  'use strict';
  var NAME = 'J.A.R.V.I.S.', O = null, HC = { el: null, id: null, tick: null, voiceOff: null, dotTick: null, news: false, tagT: null, brief: null, briefP: null, redraw: null };
  var ST = { new: 'Waiting', working: 'Working on it', answered: 'Answered', matthew: 'With Matthew', closed: 'Closed' };
  function q(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  /* 14 Dec 2026 (Matthew: "Go with the same as mine look plus the floating globe launcher"): the look is his own J.A.R.V.I.S. (assistant/jarvis):
     always dark whatever the app, his palette, Rajdhani wordmark, JetBrains Mono labels, Inter text, corner brackets, grid and scanlines, the
     globe (an SVG copy of his canvas globe). Closed, it is the floating globe with a ripple ring, a green dot for news and a speech tag.
     Fonts come from one shared folder on the site (FONTS); if they don't load, the system's fonts stand in. */
  var FONTS = '/jv-help-5e1c2a/fonts/';
  function css() {
    if (document.getElementById('jvcss')) return;
    var s = document.createElement('style'); s.id = 'jvcss';
    var F = (O && O.fonts) || FONTS, BR = 'linear-gradient(var(--jvc),var(--jvc))', BRS = [BR, BR, BR, BR, BR, BR, BR, BR].join(',');
    s.textContent = [
      '@font-face{font-family:"JV Inter";font-style:normal;font-weight:400 700;font-display:swap;src:url(' + F + 'inter.woff2) format("woff2")}',
      '@font-face{font-family:"JV Mono";font-style:normal;font-weight:400 600;font-display:swap;src:url(' + F + 'jetbrains-mono.woff2) format("woff2")}',
      '@font-face{font-family:"JV Rajdhani";font-style:normal;font-weight:600;font-display:swap;src:url(' + F + 'rajdhani-600.woff2) format("woff2")}',
      '@font-face{font-family:"JV Rajdhani";font-style:normal;font-weight:700;font-display:swap;src:url(' + F + 'rajdhani-700.woff2) format("woff2")}',
      '.jvw{--jvc:#3ee8ff;--jvc2:#1fb6d6;--jvink:#d8f6ff;--jvmut:#7fa3b4;--jvok:#4ade80;--jvbad:#ff6b6b;--jvmono:"JV Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;--jvsans:"JV Inter",Inter,system-ui,-apple-system,"Segoe UI",sans-serif;--jvdisp:"JV Rajdhani",Rajdhani,"JV Inter",system-ui,sans-serif}',
      '.jvw,.jvw *,.jvw *::before,.jvw *::after{box-sizing:border-box}.jvw :focus-visible{outline:2px solid var(--jvc);outline-offset:2px}',
      /* the globe */
      '.jvorb{color:var(--jvc);overflow:visible;display:block;flex:none}.jvorb .jvo-r{transform-box:view-box;transform-origin:50% 50%}',
      '.jvorb .jvo-t{animation:jvspin calc(60s*var(--k,1)) linear infinite}.jvorb .jvo-g{animation:jvspin calc(32s*var(--k,1)) linear infinite reverse}',
      '.jvorb .jvo-a{animation:jvspin calc(7s*var(--k,1)) linear infinite;opacity:var(--arc,0)}',
      '.jvorb .jvo-m{transform-box:fill-box;transform-origin:50% 50%;animation:jvmer calc(9s*var(--k,1)) ease-in-out infinite}.jvorb .jvo-m.m2{animation-delay:calc(-3s*var(--k,1))}.jvorb .jvo-m.m3{animation-delay:calc(-6s*var(--k,1))}',
      '.jvorb .jvo-c{transform-box:fill-box;transform-origin:50% 50%;animation:jvcore 3.2s ease-in-out infinite}.jvorb .jvo-h{transform-box:fill-box;transform-origin:50% 50%;animation:jvhalo 4s ease-in-out infinite}',
      '.jvorb.sm .jvo-t{display:none}.jvorb.is-think,.jvthink .jvhd .jvorb,.jvthink .jvsb .jvorb{--k:.18;--arc:1}.jvthink .jvhd .jvorb .jvo-h{animation-duration:1.1s}.jvthink .jvhd .jvorb .jvo-c{animation-duration:.9s}',
      '@keyframes jvspin{to{transform:rotate(360deg)}}@keyframes jvmer{0%{transform:scaleX(1)}50%{transform:scaleX(.04)}100%{transform:scaleX(1)}}',
      '@keyframes jvcore{0%,100%{opacity:.85;transform:scale(1)}50%{opacity:1;transform:scale(1.25)}}@keyframes jvhalo{0%,100%{opacity:.55;transform:scale(.92)}50%{opacity:1;transform:scale(1.06)}}',
      /* closed: the floating globe, a ripple ring, a green dot for news, a speech tag */
      '.jvfab{position:fixed;right:18px;bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:900;width:68px;height:68px;padding:0;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:var(--jvc);background:radial-gradient(circle at 50% 45%,#0f3550,#03060c 72%);box-shadow:0 0 0 1px #3ee8ff55,0 0 28px #3ee8ff55,0 12px 28px #02060c99;animation:jvfloat 4s ease-in-out infinite}',
      '.jvfab::before{content:"";position:absolute;inset:-9px;border-radius:50%;border:1px solid #3ee8ff55;animation:jvripple 2.8s ease-out infinite;pointer-events:none}',
      '.jvfab:hover{box-shadow:0 0 0 1px #3ee8ff99,0 0 38px #3ee8ff88,0 12px 28px #02060c99}.jvw.jvdark.jvfab{box-shadow:0 0 0 1px #3ee8ff66,0 0 34px #3ee8ff55,0 12px 28px #000000b0}',
      '.jvfab .jvdot{position:absolute;top:3px;right:3px;width:15px;height:15px;border-radius:50%;background:var(--jvok);border:2px solid #03060c;box-shadow:0 0 10px var(--jvok)}',
      '.jvtag{position:fixed;right:98px;bottom:calc(30px + env(safe-area-inset-bottom,0px));z-index:900;max-width:min(270px,calc(100vw - 116px));padding:9px 14px;font:500 14px/1.3 var(--jvsans);color:#fff;text-align:left;background:linear-gradient(160deg,#0b2236f5,#060f1cf5);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid #3ee8ff44;border-radius:16px 16px 4px 16px;box-shadow:0 8px 24px #02060c80;cursor:pointer;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .35s ease,transform .35s ease}',
      '.jvtag.on{opacity:1;transform:none;pointer-events:auto}.jvtag small{display:block;margin-top:1px;font-size:12.5px;color:#a9d8e6}.jvchat-on .jvfab,.jvchat-on .jvtag{display:none}',
      '@keyframes jvfloat{50%{transform:translateY(-5px)}}@keyframes jvripple{from{transform:scale(.88);opacity:.9}to{transform:scale(1.32);opacity:0}}',
      /* open: his screen as a panel, springing up from the globe */
      '.jvchat{position:fixed;right:18px;bottom:18px;z-index:950;width:392px;height:min(648px,calc(100vh - 36px));display:flex;flex-direction:column;overflow:hidden;color:var(--jvink);font:14px/1.5 var(--jvsans);color-scheme:dark;border-radius:4px;border:1px solid #3ee8ff2a;background-color:#03060c;',
      '  background-image:' + BRS + ',radial-gradient(ellipse 90% 45% at 50% 0%,#0b2a3e 0%,transparent 70%),linear-gradient(180deg,#071826,#03060c);background-size:14px 1px,1px 14px,14px 1px,1px 14px,14px 1px,1px 14px,14px 1px,1px 14px,auto,auto;',
      '  background-position:0 0,0 0,100% 0,100% 0,0 100%,0 100%,100% 100%,100% 100%,0 0,0 0;background-repeat:no-repeat;box-shadow:0 18px 50px #000000b0,0 0 40px #3ee8ff14;transform-origin:100% 100%;animation:jvpop .55s cubic-bezier(.2,1.2,.3,1) both}',
      '.jvchat::before{content:"";position:absolute;inset:0;pointer-events:none;background-image:linear-gradient(#3ee8ff0c 1px,transparent 1px),linear-gradient(90deg,#3ee8ff0c 1px,transparent 1px);background-size:28px 28px;-webkit-mask-image:linear-gradient(#000,transparent 70%);mask-image:linear-gradient(#000,transparent 70%)}',
      '.jvchat::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,#ffffff04 0 1px,transparent 1px 3px)}',
      '@keyframes jvpop{from{opacity:0;transform:translateY(24px) scale(.86)}to{opacity:1;transform:none}}',
      '@media (max-width:760px){.jvchat{inset:0;width:auto;height:auto;border-radius:0;border-left:0;border-right:0}.jvhd{padding-top:calc(12px + env(safe-area-inset-top,0px))}.jvbar{margin-bottom:calc(12px + env(safe-area-inset-bottom,0px))}}',
      '.jvhd{position:relative;z-index:1;flex:none;display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:auto auto;align-items:center;column-gap:10px;padding:12px 10px 11px 12px;border-bottom:1px solid #3ee8ff1f;cursor:pointer}',
      '.jvhd>.jvorb{grid-row:1/3}.jvhb{display:flex;align-items:center;gap:4px}',   /* the status line runs under the buttons too, so an app's long name has room */
      '.jvhd::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:1px;background:linear-gradient(90deg,transparent,var(--jvc),transparent);opacity:.5}',
      '.jvwm{display:block;min-width:0;white-space:nowrap;overflow:hidden;font:700 17px/1.15 var(--jvdisp);letter-spacing:.18em;color:#eafcff;text-shadow:0 0 16px #3ee8ff88}@media (max-width:420px){.jvwm{font-size:16px;letter-spacing:.22em}}',
      '.jvstt{grid-column:2/4;display:flex;align-items:center;gap:6px;min-width:0;margin-top:5px;font:500 10px/1.2 var(--jvmono);letter-spacing:.14em;text-transform:uppercase;color:var(--jvmut);white-space:nowrap}',
      '.jvstt i{width:6px;height:6px;border-radius:50%;flex:none;background:var(--jvok);box-shadow:0 0 8px var(--jvok)}.jvsttx{overflow:hidden;text-overflow:ellipsis}.jvthink .jvstt i{background:var(--jvc);box-shadow:0 0 8px var(--jvc)}',
      '.jvbtn{flex:none;min-height:28px;padding:0 7px;font:500 9.5px/1 var(--jvmono);letter-spacing:.08em;text-transform:uppercase;color:#a9e9f7;background:transparent;border:1px solid #3ee8ff38;border-radius:3px;cursor:pointer}.jvbtn:hover{background:#3ee8ff14;color:#fff}',
      '.jvbtn.jvx,.jvbtn.jvq{width:28px;padding:0;display:grid;place-items:center;font:500 12px/1 var(--jvmono)}.jvbtn.jvx{border-color:transparent;color:var(--jvmut)}.jvbtn.jvx:hover{color:var(--jvc);border-color:#3ee8ff38;background:transparent}',
      '@media (pointer:coarse){.jvbtn{min-height:40px;padding:0 8px}.jvbtn.jvx,.jvbtn.jvq{width:36px}}',   /* 12 Dec: a thumb-sized Clear, Earlier and close on touch screens */
      '.jvscanbar{position:absolute;left:0;right:0;bottom:-1px;height:2px;overflow:hidden;display:none}.jvthink .jvscanbar{display:block}',
      '.jvscanbar::before{content:"";position:absolute;top:0;bottom:0;width:40%;background:linear-gradient(90deg,transparent,var(--jvc),transparent);box-shadow:0 0 12px var(--jvc);animation:jvsweep 1.3s linear infinite}@keyframes jvsweep{from{left:-40%}to{left:100%}}',
      '.jvmain{position:relative;z-index:1;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}',
      '.jvbody{flex:1;min-height:0;overflow-y:auto;padding:14px 16px 10px;display:flex;flex-direction:column;gap:12px;scrollbar-width:thin;scrollbar-color:#3ee8ff33 transparent}',
      '.jvscan{position:absolute;left:0;right:0;top:-60px;height:60px;pointer-events:none;display:none;background:linear-gradient(180deg,transparent,#3ee8ff10 85%,#3ee8ff55 100%);border-bottom:1px solid #3ee8ff66;animation:jvscandown 2.4s linear infinite}.jvthink .jvscan{display:block}@keyframes jvscandown{from{top:-60px}to{top:100%}}',
      /* an empty conversation: his globe standing by */
      '.jvsp{flex:1 1 0;min-height:0;container-type:size;display:grid;place-items:center}.jvsb{display:none;flex-direction:column;align-items:center;gap:10px;font:500 10px var(--jvmono);letter-spacing:.32em;text-transform:uppercase;color:var(--jvc)}',
      '@container (min-height:130px){.jvsb{display:flex}}.jvsb .jvorb{filter:drop-shadow(0 0 22px #3ee8ff66);width:min(150px,calc(100cqh - 50px));height:min(150px,calc(100cqh - 50px))}',
      '.jvmsg{flex:none;max-width:88%;overflow-wrap:anywhere}.jvmsg.them{align-self:flex-start;color:var(--jvink)}',
      '.jvmsg.me,.jvmsg.other{align-self:flex-end;padding:9px 13px;border-radius:12px 12px 2px 12px;color:#eafcff;background:#3ee8ff12;border:1px solid #3ee8ff2e}.jvmsg.other{background:#b296ff12;border-color:#b296ff40}',
      '.jvwho{font:500 10px/1.3 var(--jvmono);letter-spacing:.2em;text-transform:uppercase;color:var(--jvc);margin-bottom:4px}.jvmsg.me .jvwho{color:var(--jvmut);text-align:right}.jvmsg.other .jvwho{color:#cbbcff}',
      '.jvtxt{white-space:pre-wrap;font-size:14.5px;line-height:1.5;overflow-wrap:anywhere}.jvtime{font:10px/1.3 var(--jvmono);letter-spacing:.06em;color:var(--jvmut);margin-top:5px}.jvmsg.me .jvtime,.jvmsg.other .jvtime{text-align:right}',
      '.jvlink{color:var(--jvc);text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}',
      '.jvrefresh{display:inline-block;margin-top:9px;padding:8px 11px;font:600 10.5px/1 var(--jvmono);letter-spacing:.12em;text-transform:uppercase;color:var(--jvc);background:#3ee8ff0a;border:1px solid #3ee8ff55;border-radius:4px;box-shadow:0 0 14px #3ee8ff1a;cursor:pointer}.jvrefresh:hover{background:#3ee8ff1c}',
      '.jvfile{display:flex;align-items:center;gap:10px;width:100%;margin-top:8px;padding:10px 12px;border:1px solid #3ee8ff38;border-radius:8px;background:linear-gradient(180deg,#0a2232f0,#061522f0);box-shadow:inset 0 1px #3ee8ff22;color:var(--jvink);font:inherit;text-align:left;cursor:pointer}',
      '.jvfile:hover{border-color:#3ee8ff77}.jvfile b{font-size:14.5px;font-weight:600;color:#eafcff}.jvfile small{display:block;margin-top:2px;font:11px var(--jvmono);letter-spacing:.04em;color:var(--jvmut)}',
      '.jvpics{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}.jvpics.one{grid-template-columns:1fr}.jvpic{padding:0;border:1px solid #3ee8ff2a;background:none;cursor:pointer;border-radius:6px;overflow:hidden}.jvpic img{display:block;width:100%;max-height:220px;object-fit:cover}',
      '.jvvoice{margin-top:6px}.jvvoice audio{width:220px;max-width:100%;height:36px}.jvvlen,.jvtrans{font-size:12px;color:#a9c6d3}.jvvlen{font-family:var(--jvmono);letter-spacing:.04em}',
      /* thinking: the existing waiting and working states, as his think line (label, typed status with a cursor, a progress bar) */
      '.jvwork{flex:none;align-self:stretch;display:flex;flex-direction:column;gap:6px}.jvtl{display:flex;align-items:center;gap:8px;font:500 10px var(--jvmono);letter-spacing:.2em;text-transform:uppercase;color:var(--jvc)}',
      '.jvdt::after{content:"";animation:jvdots 1.2s steps(4) infinite}@keyframes jvdots{0%{content:""}25%{content:"."}50%{content:".."}75%{content:"..."}}',
      '.jvtq{font:12px/1.4 var(--jvmono);color:#a9e9f7;white-space:nowrap;overflow:hidden}.jvtqx{display:inline-block;vertical-align:bottom;overflow:hidden;white-space:nowrap;width:calc(var(--n,20)*1ch);max-width:calc(100% - 12px);animation:jvtype calc(var(--n,20)*40ms) steps(var(--n,20)) both}',
      '@keyframes jvtype{from{width:0}}.jvnotype .jvtqx{animation:none}.jvcur{display:inline-block;width:7px;height:13px;background:var(--jvc);vertical-align:-2px;margin-left:3px;box-shadow:0 0 8px var(--jvc);animation:jvblink 1s steps(2) infinite}@keyframes jvblink{50%{opacity:0}}',
      '.jvtb{position:relative;width:88%;height:3px;border-radius:3px;background:#3ee8ff14;overflow:hidden}.jvtb::before{content:"";position:absolute;top:0;bottom:0;width:35%;background:linear-gradient(90deg,var(--jvc2),var(--jvc));box-shadow:0 0 8px var(--jvc);animation:jvsweep 1.6s ease-in-out infinite alternate}',
      '.jvnote{flex:none;align-self:center;text-align:center;font-size:12.5px;color:#a9c6d3;padding:6px 12px;border:1px dashed #3ee8ff38;border-radius:4px;background:#03060c99}',
      '.jvold{flex:none;display:block;width:100%;text-align:left;padding:10px 12px;border:1px solid #3ee8ff2a;border-radius:6px;background:#0a1a26cc;color:var(--jvink);cursor:pointer;font:inherit}.jvold:hover{border-color:#3ee8ff77;background:#0c2232cc}',
      /* 14 Dec 2026 (Matthew: staff go to J.A.R.V.I.S. first): the sign-in brief under the greeting, and the quick buttons (44 px, a scrolling
         row above the input once a conversation is on; in an empty one they sit under the greeting) */
      '.jvbrief{display:flex;flex-direction:column;gap:5px;margin-top:2px}.jvbl{display:flex;gap:9px;align-items:baseline;font-size:14.5px;line-height:1.45;color:#eafcff}',
      '.jvbl::before{content:"";width:6px;height:6px;flex:none;border-radius:50%;background:var(--jvc);box-shadow:0 0 8px var(--jvc);transform:translateY(-2px)}',
      '.jvchips{position:relative;z-index:1;flex:none;display:flex;gap:8px;padding:8px 12px 0;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch}.jvchips::-webkit-scrollbar{display:none}.jvchips[hidden]{display:none}',
      '.jvchipsb{flex:none;align-self:stretch;flex-wrap:wrap;overflow:visible;padding:2px 0 0}',
      '.jvchip{flex:none;min-height:44px;padding:0 15px;display:inline-flex;align-items:center;gap:7px;font:500 13.5px/1.2 var(--jvsans);color:#d8f6ff;white-space:nowrap;background:#3ee8ff10;border:1px solid #3ee8ff47;border-radius:22px;cursor:pointer;transition:background .15s,border-color .15s}',
      '.jvchip:hover{background:#3ee8ff24;border-color:#3ee8ff99;color:#fff}.jvchip:disabled{opacity:.5;cursor:default}.jvchip svg{flex:none;color:var(--jvc)}',
      /* the input, as his */
      '.jvtray{position:relative;z-index:1;flex:none;display:flex;gap:8px;padding:8px 14px 0;overflow-x:auto}.jvtray[hidden],.jvrec[hidden]{display:none}',
      '.jvtray1{position:relative;flex:none;width:64px;height:64px;border-radius:6px;overflow:hidden;border:1px solid #3ee8ff44}.jvtray1 img{width:100%;height:100%;object-fit:cover;display:block}',
      '.jvtrayx{position:absolute;top:2px;right:2px;width:24px;height:24px;border-radius:50%;border:0;background:rgba(0,0,0,.7);color:#fff;font:700 15px/24px sans-serif;padding:0;cursor:pointer}',
      '.jvrec{position:relative;z-index:1;flex:none;display:flex;align-items:center;gap:8px;padding:8px 14px 0;flex-wrap:wrap;color:var(--jvink)}.jvrec audio{height:34px;max-width:200px}',
      '.jvrecdot{width:10px;height:10px;border-radius:50%;background:var(--jvbad);box-shadow:0 0 8px var(--jvbad);animation:jvp 1s infinite}@keyframes jvp{50%{opacity:.3}}.jvrectime{font:500 12px var(--jvmono);letter-spacing:.04em}',
      '.jvrecb{padding:6px 10px;font:600 10.5px/1 var(--jvmono);letter-spacing:.1em;text-transform:uppercase;color:var(--jvc);background:transparent;border:1px solid #3ee8ff55;border-radius:4px;cursor:pointer}.jvrecb.go{background:var(--jvc);color:#022231;border-color:var(--jvc)}',
      '.jvbar{position:relative;z-index:1;flex:none;display:flex;gap:6px;align-items:flex-end;margin:8px 12px 12px;padding:6px;border:1px solid #3ee8ff38;border-radius:10px;background:#03060ccc;box-shadow:inset 0 0 20px #3ee8ff0a}.jvbar:focus-within{border-color:#3ee8ff77;box-shadow:inset 0 0 20px #3ee8ff12,0 0 18px #3ee8ff1f}',
      '.jvbar textarea{flex:1;min-width:0;resize:none;height:40px;min-height:40px;max-height:140px;margin:0;padding:10px 6px;line-height:1.35;border:0;outline:0;border-radius:0;background:transparent;color:var(--jvink);font:14.5px/1.35 var(--jvsans);box-shadow:none}.jvbar textarea::placeholder{color:var(--jvmut);opacity:1}',
      '.jvround,.jvsend{width:40px;height:40px;flex:none;padding:0;display:grid;place-items:center;border-radius:8px;cursor:pointer;color:var(--jvc);background:#3ee8ff18;border:1px solid #3ee8ff55}.jvround:hover{background:#3ee8ff2a}.jvround:disabled,.jvsend:disabled{opacity:.45;cursor:default}',
      '.jvround.on{color:var(--jvbad);border-color:var(--jvbad);background:#ff6b6b18}.jvsend{background:var(--jvc);color:#022231;border-color:var(--jvc);box-shadow:0 0 16px #3ee8ff66}.jvsend:hover{box-shadow:0 0 22px #3ee8ff99}',
      '.jvtoast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:1000;max-width:90vw;padding:10px 16px;color:var(--jvink);background:#03060cf2;border:1px solid #3ee8ff55;border-radius:6px;font:500 13.5px/1.4 var(--jvsans);box-shadow:0 0 24px #3ee8ff22,0 6px 18px #000000aa}',
      '.jvview{position:fixed;inset:0;z-index:1001;background:rgba(0,0,0,.85);display:grid;place-items:center;cursor:zoom-out}.jvview img{max-width:96vw;max-height:92vh}',
      /* reduced motion: everything holds still; the words still show */
      '@media (prefers-reduced-motion:reduce){.jvw,.jvw::before,.jvw::after,.jvw *,.jvw *::before,.jvw *::after{animation:none!important;transition:none!important}.jvscan{display:none!important}.jvscanbar::before,.jvtb::before{left:30%}.jvdt::after{content:"..."}}'
    ].join('\n');
    document.head.appendChild(s);
    if (!document.getElementById('jvdefs')) {   /* the globe's gradients, once a page */
      var d = document.createElement('div');
      d.innerHTML = '<svg id="jvdefs" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false"><defs>' +
        '<radialGradient id="jvoF" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="#3ee8ff" stop-opacity=".38"/><stop offset=".6" stop-color="#0b2a3e" stop-opacity=".55"/><stop offset="1" stop-color="#03060c" stop-opacity=".2"/></radialGradient>' +
        '<radialGradient id="jvoH" cx="50%" cy="50%" r="50%"><stop offset=".45" stop-color="#3ee8ff" stop-opacity=".28"/><stop offset="1" stop-color="#3ee8ff" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="jvoC" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffffff"/><stop offset=".4" stop-color="#dffbff"/><stop offset="1" stop-color="#3ee8ff" stop-opacity="0"/></radialGradient></defs></svg>';
      document.body.appendChild(d.firstChild);
    }
  }
  /* his globe, small: tick ring, dashed ring, sweeping arc (while thinking), a wireframe globe whose meridians turn, a lit core */
  function orb(size, cls) {
    return '<svg class="jvorb ' + (cls || '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      '<circle class="jvo-h" cx="50" cy="50" r="49" fill="url(#jvoH)"/>' +
      '<g class="jvo-r jvo-t"><circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="3" stroke-dasharray="1 3.2"/></g>' +
      '<g class="jvo-r jvo-g"><circle cx="50" cy="50" r="39" fill="none" stroke="currentColor" stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="22 5 3 5"/></g>' +
      '<g class="jvo-r jvo-a"><circle cx="50" cy="50" r="39" fill="none" stroke="#eafcff" stroke-width="3" stroke-linecap="round" stroke-dasharray="34 211"/></g>' +
      '<circle cx="50" cy="50" r="28" fill="url(#jvoF)" stroke="currentColor" stroke-width="2"/>' +
      '<g fill="none" stroke="currentColor" stroke-width="1.3" stroke-opacity=".75"><ellipse class="jvo-m" cx="50" cy="50" rx="28" ry="28"/><ellipse class="jvo-m m2" cx="50" cy="50" rx="28" ry="28"/><ellipse class="jvo-m m3" cx="50" cy="50" rx="28" ry="28"/>' +
      '<ellipse cx="50" cy="50" rx="28" ry="7"/><ellipse cx="50" cy="38" rx="24" ry="4.5" stroke-opacity=".5"/><ellipse cx="50" cy="62" rx="24" ry="4.5" stroke-opacity=".5"/></g>' +
      '<circle class="jvo-c" cx="50" cy="50" r="8" fill="url(#jvoC)"/></svg>';
  }
  /* the app's own name for the status line: what the mount passes (app: a name, or a function giving one), else the page's own name */
  function appName() {
    var n = O && O.app; if (typeof n === 'function') { try { n = n(); } catch (e) { n = ''; } }
    if (!n) { var m = document.querySelector('meta[name="application-name"]'); n = (m && m.content) || document.title || ''; }
    return String(n || '').replace(/\s+/g, ' ').trim();
  }
  function first() { var n = String((O && O.me && O.me()) || '').trim(); return n ? n.split(/\s+/)[0] : ''; }
  function theme(el) { if (el) el.classList.toggle('jvdark', !!(O.dark && O.dark())); }
  function toast(t, m) { var x = q('div', 'jvtoast jvw', t + (m ? ': ' + m : '')); document.body.appendChild(x); setTimeout(function () { x.remove(); }, 4200); }
  function len(s) { s = Math.max(0, Math.round(+s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function seen(t) { try { var s = JSON.parse(localStorage.getItem(O.seenKey) || '{}'); if (t) { s[t.id] = t.updated; localStorage.setItem(O.seenKey, JSON.stringify(s)); } return s; } catch (e) { return {}; } }
  function when(at) { if (!at) return ''; var d = new Date(at * 1000), t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + t; }
  function view(src) { var v = q('div', 'jvview'), im = document.createElement('img'); im.src = src; im.alt = ''; v.appendChild(im); v.addEventListener('click', function () { v.remove(); }); document.body.appendChild(v); }
  /* a phone photo made small enough to send: at most 1600 px, JPEG */
  function shrink(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () { var k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(function (b) { b ? res(b) : rej(new Error('That photo could not be read.')); }, 'image/jpeg', 0.85); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That photo could not be read. Try a JPEG or PNG.')); };
      im.src = url;
    });
  }
  function picker(tray) {
    var pics = [];
    var paint = function () {
      tray.textContent = ''; tray.hidden = !pics.length;
      pics.forEach(function (p, i) { var c = q('div', 'jvtray1'), im = document.createElement('img'); im.src = p.url; im.alt = ''; c.appendChild(im);
        var x = q('button', 'jvtrayx', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove photo'); x.addEventListener('click', function () { URL.revokeObjectURL(p.url); pics.splice(i, 1); paint(); }); c.appendChild(x); tray.appendChild(c); });
    };
    var add = function (files) {
      files = files.filter(function (f) { return /^image\//.test(f.type || '') || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name || ''); });
      var room = 4 - pics.length; if (files.length > room) toast('Up to 4 photos', 'send these, then add more in the next message');
      files.slice(0, Math.max(0, room)).forEach(function (f) {
        shrink(f).then(function (bl) { return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res({ bl: bl, data: String(r.result).split(',')[1] || '' }); }; r.readAsDataURL(bl); }); })
          .then(function (o) { if (pics.length >= 4) return; pics.push({ data: o.data, url: URL.createObjectURL(o.bl) }); paint(); })
          .catch(function (e) { toast('Not added', (e && e.message) || 'that photo could not be read'); });
      });
    };
    return { pick: function () { var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.addEventListener('change', function () { add([].slice.call(inp.files || [])); }); inp.click(); },
      add: add, count: function () { return pics.length; }, data: function () { return pics.map(function (p) { return p.data; }); }, clear: function () { pics.forEach(function (p) { URL.revokeObjectURL(p.url); }); pics = []; paint(); } };
  }
  /* one voice note a message, up to 2 minutes (the field app's recorder: MediaRecorder with whatever the browser gives) */
  function voice(strip, btn) {
    var MAX = 120, rec = null, stream = null, chunks = [], t0 = 0, tick = null, note = null, drop = false, then = null, gen = 0, stopping = false;
    var MIC = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
    var STOP = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>';
    var secsNow = function () { return Math.min(MAX, (Date.now() - t0) / 1000); };
    var release = function () { if (stream) { try { stream.getTracks().forEach(function (k) { k.stop(); }); } catch (e) {} } stream = null; };
    var paint = function () {
      strip.textContent = ''; btn.innerHTML = rec ? STOP : MIC; btn.classList.toggle('on', !!rec); btn.disabled = !!note && !rec;
      btn.setAttribute('aria-label', rec ? 'Stop recording' : 'Record a voice note'); btn.title = rec ? 'Stop recording' : (note ? 'One voice note a message' : 'Record a voice note');
      if (rec) {
        strip.appendChild(q('span', 'jvrecdot')); strip.appendChild(q('span', 'jvrectime', 'Recording ' + len(secsNow()) + ' / ' + len(MAX)));
        var cn = q('button', 'jvrecb', 'Cancel'), dn = q('button', 'jvrecb go', 'Done'); cn.type = dn.type = 'button';
        cn.addEventListener('click', function () { stop(true); }); dn.addEventListener('click', function () { stop(false); }); strip.appendChild(cn); strip.appendChild(dn);
      } else if (note) {
        var au = document.createElement('audio'); au.controls = true; au.preload = 'metadata'; au.src = note.url; strip.appendChild(au); strip.appendChild(q('span', 'jvrectime', len(note.secs)));
        var x = q('button', 'jvrecb', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove the voice note'); x.addEventListener('click', function () { clear(); }); strip.appendChild(x);
      }
      strip.hidden = !rec && !note;
    };
    var clear = function () { if (note) URL.revokeObjectURL(note.url); note = null; paint(); };
    var finish = function (r, mine) {
      if (mine !== gen || rec !== r) return;
      var secs = secsNow(), type = (r.mimeType || (chunks[0] && chunks[0].type) || 'audio/webm'), bl = new Blob(chunks, { type: type }), go = then;
      clearInterval(tick); tick = null; rec = null; chunks = []; then = null; stopping = false; release();
      if (drop) { paint(); return; }
      if (secs < 1 || bl.size < 300) { paint(); toast('Too short', 'tap the mic, talk, then tap it again'); return; }
      if (bl.size > 6 * 1024 * 1024) { paint(); toast('Too long to send', 'keep a voice note under 2 minutes'); return; }
      var fr = new FileReader();
      fr.onload = function () { note = { data: String(fr.result).split(',')[1] || '', mime: type.split(';')[0], secs: Math.max(1, Math.round(secs)), url: URL.createObjectURL(bl) }; paint(); if (go) go(); };
      fr.onerror = function () { paint(); toast('Not added', 'that recording could not be read'); }; fr.readAsDataURL(bl);
    };
    var stop = function (cancel, after) {
      if (!rec) { if (after) after(); return; }
      if (stopping) { if (cancel) { drop = true; then = null; } else if (after) then = after; return; }
      stopping = true; drop = !!cancel; then = cancel ? null : (after || null);
      try { if (rec.state !== 'inactive') rec.stop(); else finish(rec, gen); } catch (e) { finish(rec, gen); }
    };
    var start = function () {
      if (rec || note) return;
      if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Voice notes don’t work here', 'type it instead'); return; }
      var mine = ++gen; btn.disabled = true;
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
        btn.disabled = false;
        if (mine !== gen || !document.body.contains(strip)) { try { s.getTracks().forEach(function (k) { k.stop(); }); } catch (e) {} return; }
        stream = s; var mt = '', c = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/aac'];
        if (MediaRecorder.isTypeSupported) for (var i = 0; i < c.length; i++) if (MediaRecorder.isTypeSupported(c[i])) { mt = c[i]; break; }
        var r; try { r = mt ? new MediaRecorder(s, { mimeType: mt }) : new MediaRecorder(s); } catch (e) { try { r = new MediaRecorder(s); } catch (e2) { release(); toast('Voice notes don’t work here', 'type it instead'); return; } }
        chunks = []; drop = false; then = null; stopping = false; rec = r;
        r.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        r.onstop = function () { finish(r, mine); };
        r.onerror = function () { drop = true; finish(r, mine); toast('Recording stopped', 'something went wrong with the microphone'); };
        r.start(); t0 = Date.now();
        tick = setInterval(function () { if (!rec || stopping) return; if (secsNow() >= MAX) { stop(false); toast('2 minutes is the limit', 'the voice note is ready to send'); return; } var tm = strip.querySelector('.jvrectime'); if (tm) tm.textContent = 'Recording ' + len(secsNow()) + ' / ' + len(MAX); }, 250);
        paint();
      }, function (e) {
        btn.disabled = false; var n = (e && e.name) || '';
        toast(n === 'NotAllowedError' || n === 'SecurityError' ? 'Microphone not allowed' : 'No microphone', n === 'NotAllowedError' || n === 'SecurityError' ? 'allow the microphone for this site in your browser settings' : 'type it instead');
      });
    };
    paint();
    return { toggle: function () { if (rec) stop(false); else start(); }, stop: stop, busy: function () { return !!rec; },
      data: function () { return note ? { data: note.data, mime: note.mime, secs: note.secs } : null; }, clear: clear,
      off: function () { gen++; if (rec) { drop = true; try { rec.stop(); } catch (e) {} } rec = null; clearInterval(tick); tick = null; release(); if (note) URL.revokeObjectURL(note.url); note = null; } };
  }
  function extras(box, m, tid) {
    var ph = (m.photos || []).filter(function (p) { return p && p.n; });
    if (ph.length) { var g = q('div', 'jvpics' + (ph.length === 1 ? ' one' : ''));
      ph.forEach(function (p, i) { var bt = q('button', 'jvpic'); bt.type = 'button'; bt.setAttribute('aria-label', 'Photo ' + (i + 1)); var im = document.createElement('img'); im.loading = 'lazy'; im.alt = ''; im.src = O.fileUrl(tid, p.n); bt.appendChild(im);
        bt.addEventListener('click', function () { view(O.fileUrl(tid, p.n)); }); g.appendChild(bt); });
      box.appendChild(g); }
    (m.files || []).forEach(function (f) { if (!f || !f.n) return; var fb = q('button', 'jvfile'); fb.type = 'button'; var tx = q('span'); tx.appendChild(q('b', null, 'Open ' + String(f.n).replace(/\.pdf$/i, '').replace(/[-_]+/g, ' '))); tx.appendChild(q('small', null, 'PDF · ' + Math.max(1, Math.round((f.size || 0) / 1024)) + ' KB'));
      fb.appendChild(tx); fb.addEventListener('click', function () { window.open(O.fileUrl(tid, f.n), '_blank', 'noopener'); }); box.appendChild(fb); });
    (m.audio || []).forEach(function (a) { if (!a || !a.n) return; var v = q('div', 'jvvoice'), au = document.createElement('audio'); au.controls = true; au.preload = 'none'; au.src = O.fileUrl(tid, a.n); v.appendChild(au);
      v.appendChild(q('div', 'jvvlen', 'Voice note · ' + len(a.secs))); if (a.text) v.appendChild(q('div', 'jvtrans', 'Transcript: ' + a.text)); else if (a.failed) v.appendChild(q('div', 'jvtrans', 'Transcript: could not be made.')); box.appendChild(v); });
  }
  function linked(text) {
    var d = q('div', 'jvtxt'), s = String(text || ''), re = /https?:\/\/[^\s<>"]+/g, last = 0, m;
    while ((m = re.exec(s))) { var u = m[0].replace(/[.,;:!?)\]]+$/, ''); if (m.index > last) d.appendChild(document.createTextNode(s.slice(last, m.index)));
      var a = q('a', 'jvlink', u); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; d.appendChild(a); last = m.index + u.length; re.lastIndex = last; }
    if (last < s.length) d.appendChild(document.createTextNode(s.slice(last)));
    return d;
  }
  function fab() {
    if (document.getElementById('jvfab')) return;
    var b = q('button', 'jvfab jvw'); b.id = 'jvfab'; b.type = 'button'; b.setAttribute('aria-label', 'Chat with ' + NAME); b.title = NAME;
    b.innerHTML = orb(54) + '<span class="jvdot" hidden></span>';
    /* the speech tag beside the globe: says hello once a visit, says when a reply is waiting, and shows on hover; it never stays over the page */
    var g = q('div', 'jvtag jvw'); g.id = 'jvtag'; g.setAttribute('aria-hidden', 'true');
    if (O.offsetPhone && window.matchMedia && matchMedia('(max-width:760px)').matches) { b.style.bottom = 'calc(' + O.offsetPhone + 'px + env(safe-area-inset-bottom, 0px))'; g.style.bottom = 'calc(' + (O.offsetPhone + 12) + 'px + env(safe-area-inset-bottom, 0px))'; }
    b.addEventListener('click', function () { chat(); });
    g.addEventListener('click', function () { chat(); });
    b.addEventListener('mouseenter', function () { tag(HC.news ? 'news' : 'hi', 0); });
    b.addEventListener('mouseleave', function () { tag(null); });
    theme(b); document.body.appendChild(g); document.body.appendChild(b); dot(); clearInterval(HC.dotTick); HC.dotTick = setInterval(dot, 120000);
    /* hello once a visit; it waits (at most 2.5 s) for the sign-in brief, so the tag can say what is waiting for them */
    var k = O.seenKey + '.hi', t0 = Date.now(); briefLoad();
    try { if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1');
      Promise.race([HC.briefP, new Promise(function (r) { setTimeout(r, 2500); })]).then(function () {
        setTimeout(function () { if (!HC.news && !HC.el) tag('hi', HC.brief && HC.brief.tag ? 8000 : 6000); }, Math.max(0, 900 - (Date.now() - t0))); }); } } catch (e) {}
  }
  /* the sign-in brief (14 Dec 2026, Matthew: staff go to J.A.R.V.I.S. first): 1-3 short lines from the person's own data, read once a visit from
     the app's own read-only action (mount's brief). Nothing to report, or no answer: the normal greeting */
  function briefLoad() {
    HC.brief = null; if (!O || !O.brief) { HC.briefP = Promise.resolve(null); return HC.briefP; }
    var p; try { p = typeof O.brief === 'function' ? O.brief() : O.call(O.brief); } catch (e) { p = null; }
    HC.briefP = Promise.resolve(p).then(function (j) {
      if (!j || j.ok === false) return null;
      var L = (Array.isArray(j.lines) ? j.lines : []).map(function (x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 3);
      return { lines: L, tag: L.length && j.tag ? String(j.tag).trim() : '', role: j.role || '', mode: j.mode || '' };
    }).catch(function () { return null; }).then(function (b) { if (O) HC.brief = b; if (HC.el && HC.redraw) HC.redraw(); return b; });
    return HC.briefP;
  }
  /* the quick buttons for this person now: mount's chips (an array, or a function of what the brief says about them) */
  function chipList() {
    var c = O && O.chips, b = HC.brief || {};
    if (typeof c === 'function') { try { c = c({ role: b.role || '', mode: b.mode || '', brief: HC.brief }); } catch (e) { c = []; } }
    return (Array.isArray(c) ? c : []).map(function (x) {
      if (typeof x === 'string') return x.trim().length > 1 ? { label: x.trim(), send: x.trim() } : null;
      if (!x || !x.label) return null;
      return x.fill != null ? { label: String(x.label), fill: String(x.fill) } : { label: String(x.label), send: String(x.send || x.label) };
    }).filter(Boolean).slice(0, 8);
  }
  function tag(kind, ms) {
    var g = document.getElementById('jvtag'); if (!g) return; clearTimeout(HC.tagT);
    if (!kind) { g.classList.remove('on'); return; }
    var f = first(); g.textContent = '';
    var bt = kind === 'hi' && HC.brief && HC.brief.tag;   /* 14 Dec: the sign-in brief's first thing ("Hi Claire, 2 follow-ups due today") */
    g.appendChild(document.createTextNode(kind === 'news' ? (f ? f + ', a reply is waiting' : 'A reply is waiting')
      : bt ? (f ? 'Hi ' + f + ', ' + bt : bt.charAt(0).toUpperCase() + bt.slice(1)) : (f ? 'Hi ' + f + ', need a hand?' : 'Need a hand?')));
    g.appendChild(q('small', null, kind === 'news' ? 'Tap to read it' : bt && HC.brief.lines.length > 1 ? 'Tap to see the rest' : 'Ask ' + NAME));
    g.classList.add('on'); if (ms) HC.tagT = setTimeout(function () { g.classList.remove('on'); }, ms);
  }
  function dot() {
    var b = document.getElementById('jvfab'); if (!b || HC.el) return; theme(b);
    O.call('jvlist').then(function (j) { if (!j || !j.ok) return; var s = seen(), un = (j.tickets || []).some(function (t) { var l = t.msgs[t.msgs.length - 1]; return t.status !== 'closed' && l && l.jarvis && (s[t.id] || 0) < t.updated; }); var d = b.querySelector('.jvdot'); if (d) d.hidden = !un;
      if (un && !HC.news) tag('news', 9000); HC.news = un; }).catch(function () {});
  }
  function chat(openId) {
    if (HC.voiceOff) { HC.voiceOff(); HC.voiceOff = null; }
    if (HC.el) HC.el.remove();
    var w = q('div', 'jvchat jvw'); HC.el = w; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', NAME); theme(w);
    var hd = q('div', 'jvhd'); hd.insertAdjacentHTML('beforeend', orb(38));
    var hb = q('div', 'jvhb'), stt = q('div', 'jvstt'), sttx = q('span', 'jvsttx'); hd.appendChild(q('div', 'jvwm jvttl', NAME)); stt.appendChild(q('i')); stt.appendChild(sttx);
    var nw = q('button', 'jvbtn', 'Clear'), er = q('button', 'jvbtn', 'Earlier'), cx = q('button', 'jvbtn jvx'); [nw, er, cx].forEach(function (x) { x.type = 'button'; }); cx.setAttribute('aria-label', 'Close');
    cx.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6 6 18"/></svg>';
    /* 12 Dec 2026 (Matthew: "in each app that weve built there needs to be a how to use pdf with pictures"): ? opens the chat's own guide */
    var hp = q('button', 'jvbtn jvq', '?'); hp.type = 'button'; hp.setAttribute('aria-label', 'How to use the chat'); hp.title = 'How to use the chat';
    hp.addEventListener('click', function () { window.open('/jv-help-5e1c2a/jarvis-chat-how-to.pdf', '_blank', 'noopener'); });
    nw.title = 'Close this conversation; start fresh'; hb.appendChild(hp); hb.appendChild(nw); hb.appendChild(er); hb.appendChild(cx); hd.appendChild(hb); hd.appendChild(stt); hd.appendChild(q('span', 'jvscanbar')); w.appendChild(hd);
    var status = function (s) { var a = appName(), x = (a ? a + ' · ' : '') + (s || 'online'); sttx.textContent = x; stt.title = x; };
    var main = q('div', 'jvmain'), body = q('div', 'jvbody'); main.appendChild(body); main.appendChild(q('div', 'jvscan')); w.appendChild(main);
    var bar = q('div', 'jvbar'), ta = q('textarea'), sb = q('button', 'jvsend'); ta.rows = 1; ta.maxLength = 2000; ta.placeholder = 'Message ' + NAME; ta.setAttribute('aria-label', 'Message ' + NAME); sb.type = 'button'; sb.setAttribute('aria-label', 'Send');
    sb.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/></svg>';
    var pb = q('button', 'jvround'); pb.type = 'button'; pb.setAttribute('aria-label', 'Add a photo'); pb.title = 'Add a photo';
    pb.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
    var tray = q('div', 'jvtray'); tray.hidden = true; var picks = picker(tray); pb.addEventListener('click', function () { picks.pick(); });
    var mb = q('button', 'jvround'); mb.type = 'button'; var rstrip = q('div', 'jvrec'); rstrip.hidden = true; var vo = voice(rstrip, mb); HC.voiceOff = vo.off; mb.addEventListener('click', function () { vo.toggle(); });
    ta.addEventListener('paste', function (e) { var fs = [].slice.call((e.clipboardData && e.clipboardData.files) || []); if (fs.length) { e.preventDefault(); picks.add(fs); } });
    var crow = q('div', 'jvchips'); crow.hidden = true; crow.setAttribute('role', 'group'); crow.setAttribute('aria-label', 'Quick questions');
    bar.appendChild(pb); bar.appendChild(mb); bar.appendChild(ta); bar.appendChild(sb); w.appendChild(crow); w.appendChild(tray); w.appendChild(rstrip); w.appendChild(bar);
    document.body.appendChild(w); document.body.classList.add('jvchat-on');
    var cur = null, fresh = false, listing = false, me = O.me();
    var close = function () { HC.redraw = null; clearInterval(HC.tick); if (HC.voiceOff) { HC.voiceOff(); HC.voiceOff = null; } if (HC.el) HC.el.remove(); HC.el = null; document.body.classList.remove('jvchat-on'); if (/^#jarvis/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); dot(); };
    cx.addEventListener('click', close);
    hd.addEventListener('click', function (e) { if (!e.target.closest('button')) close(); });
    var bubble = function (cls, who, text, at, refresh, files, tid, photos, audio) {
      var b = q('div', 'jvmsg ' + cls); if (who) b.appendChild(q('div', 'jvwho', who)); if (text || !(audio || []).length) b.appendChild(linked(text));
      if (tid) extras(b, { files: files, photos: photos, audio: audio }, tid);
      if (at) b.appendChild(q('div', 'jvtime', when(at)));
      if (refresh) { var rb = q('button', 'jvrefresh', 'Refresh now'); rb.type = 'button'; rb.addEventListener('click', function () { location.reload(); }); b.appendChild(rb); }
      body.appendChild(b);
    };
    var typed = '';   /* the thinking line types itself once per state, not again on every 15-second read */
    var draw = function (t) {
      theme(w); body.textContent = '';
      var busy = !!t && (t.status === 'new' || t.status === 'working'), lab = !busy ? '' : t.status === 'new' ? 'Waiting' : 'Working';
      w.classList.toggle('jvthink', busy); status(busy ? lab : '');
      /* an empty space above a short conversation holds his globe, standing by (it shows only when there is room) */
      var sp = q('div', 'jvsp'), sbx = q('div', 'jvsb'); sbx.insertAdjacentHTML('beforeend', orb(150)); sbx.appendChild(q('span', null, busy ? lab : 'Standing by')); sp.appendChild(sbx); body.appendChild(sp);
      var hr = new Date().getHours(), tod = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
      bubble('them', NAME, tod + '. ' + (O.greeting || 'J.A.R.V.I.S. at your service. Tell me what you need changed, and I’ll see to it.'));
      var ch = chipList();
      if (!t && HC.brief && HC.brief.lines.length) {   /* the sign-in brief, under the greeting, in an empty conversation */
        var bb = q('div', 'jvmsg them'), bl = q('div', 'jvbrief'); bb.appendChild(q('div', 'jvwho', 'For you today'));
        HC.brief.lines.forEach(function (x) { bl.appendChild(q('div', 'jvbl', x)); }); bb.appendChild(bl); body.appendChild(bb);
      }
      if (!t && O.memory !== false) body.appendChild(q('div', 'jvnote', 'J.A.R.V.I.S. remembers your earlier chats in this app.'));   /* 15 Dec 2026: memory (shared/jv-chat/jv-history.php) */
      if (!t && ch.length) { var cb = q('div', 'jvchips jvchipsb'); cb.setAttribute('role', 'group'); cb.setAttribute('aria-label', 'Quick questions'); chipsInto(cb, ch); body.appendChild(cb); }
      crow.textContent = ''; crow.hidden = !t || !ch.length; if (t && ch.length) chipsInto(crow, ch);
      if (t) {
        var mf = first();
        t.msgs.forEach(function (m, i) { var cls = m.jarvis ? 'them' : (m.mine ? 'me' : 'other'); bubble(cls, m.jarvis ? NAME : (m.mine ? mf : m.from), m.text, m.at, m.jarvis && m.refresh && i === t.msgs.length - 1, m.files, t.id, m.photos, m.audio); });
        if (busy) {
          var line = t.status === 'new' ? 'Sent · picks it up within a few minutes' : NAME + ' is on it', key = t.id + '/' + t.status;
          var wk = q('div', 'jvwork' + (typed === key ? ' jvnotype' : '')), tl = q('div', 'jvtl'), tq = q('div', 'jvtq'), tx = q('span', 'jvtqx', line), lb = q('span', null, lab); typed = key;
          tl.insertAdjacentHTML('beforeend', orb(16, 'sm is-think')); lb.appendChild(q('span', 'jvdt')); tl.appendChild(lb);
          tx.style.setProperty('--n', String(line.length)); tq.appendChild(tx); tq.appendChild(q('span', 'jvcur')); wk.setAttribute('role', 'status');
          wk.appendChild(tl); wk.appendChild(tq); wk.appendChild(q('div', 'jvtb')); body.appendChild(wk);
        }
        else if (t.status === 'matthew') body.appendChild(q('div', 'jvnote', 'Passed to Matthew. He’ll get back to you.'));
        else if (t.status === 'closed') body.appendChild(q('div', 'jvnote', 'This chat is closed. Start a new one any time.'));
        seen(t);
      }
      body.scrollTop = body.scrollHeight;
    };
    /* a quick button sends its words exactly as if typed; one that only starts a sentence puts it in the box to finish */
    var PEN = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>';
    var chipsInto = function (box, ch) {
      ch.forEach(function (c, i) {
        var b = q('button', 'jvchip' + (c.fill != null ? ' fill' : '')); b.type = 'button'; b.setAttribute('data-chip', String(i));
        if (c.fill != null) { b.insertAdjacentHTML('beforeend', PEN); b.title = 'Starts the message for you to finish'; }
        b.appendChild(document.createTextNode(c.label + (c.fill != null && !/…$/.test(c.label) ? '…' : '')));
        b.addEventListener('click', function () { useChip(c); }); box.appendChild(b);
      });
    };
    var useChip = function (c) {
      if (c.fill != null) { ta.value = c.fill; ta.dispatchEvent(new Event('input')); ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {} return; }
      if (sb.disabled) return; ta.value = c.send; send();
    };
    er.addEventListener('click', function () {
      if (listing) { listing = false; er.textContent = 'Earlier'; draw(cur); return; }
      listing = true; er.textContent = 'Back'; body.textContent = ''; crow.hidden = true; w.classList.remove('jvthink'); status('Earlier chats'); body.appendChild(q('div', 'jvnote', 'Loading earlier conversations…'));
      O.call('jvlist').then(function (j) {
        if (!listing || !HC.el) return; body.textContent = ''; var ts = (j && j.ok && j.tickets) || [];
        if (!ts.length) { body.appendChild(q('div', 'jvnote', 'No earlier conversations.')); return; }
        ts.forEach(function (t) {
          var m0 = t.msgs.filter(function (m) { return !m.jarvis; })[0] || t.msgs[0] || {}, first = m0.text || ((m0.photos || []).length ? 'Photo' : (m0.audio || []).length ? 'Voice note' : '');
          var b = q('button', 'jvold'); b.type = 'button'; b.appendChild(q('div', 'jvtxt', first.length > 160 ? first.slice(0, 160) + '…' : first));
          b.appendChild(q('div', 'jvtime', (t.by && t.by !== me ? t.by + ' · ' : '') + when(t.updated) + ' · ' + (ST[t.status] || t.status)));
          b.addEventListener('click', function () { listing = false; er.textContent = 'Earlier'; fresh = false; openId = t.id; HC.id = t.id; cur = t; draw(t); ta.focus(); });
          body.appendChild(b);
        });
      }).catch(function () { if (listing && HC.el) { body.textContent = ''; body.appendChild(q('div', 'jvnote', 'Could not load them. Try again.')); } });
    });
    nw.addEventListener('click', function () { var was = HC.id; fresh = true; listing = false; er.textContent = 'Earlier'; cur = null; HC.id = null; openId = null; draw(null); ta.focus(); if (was) O.call('jvclose', { id: was }).catch(function () {}); });
    var load = function () {
      if (!HC.el) return;
      O.call('jvlist').then(function (j) {
        if (!HC.el || !j || !j.ok) return;
        var ts = j.tickets || [], pick = null; ts.forEach(function (t) { seen(t); });
        if (HC.id) pick = ts.filter(function (t) { return t.id === HC.id; })[0] || null;
        else if (fresh) pick = null;
        else if (openId) pick = ts.filter(function (t) { return t.id === openId; })[0] || null;
        else pick = ts.filter(function (t) { return t.status !== 'closed' && t.by === me; })[0] || null;
        if (pick) { HC.id = pick.id; cur = pick; }
        if (!listing && ![].some.call(body.querySelectorAll('audio'), function (a) { return !a.paused && !a.ended; })) draw(cur);
      }).catch(function () {});
    };
    var send = function () {
      if (vo.busy()) { vo.stop(false, send); return; }
      var v = ta.value.trim(), np = picks.count(), vn = vo.data(); if (v.length < 2 && !np && !vn) return;
      sb.disabled = pb.disabled = mb.disabled = true;
      O.call('jvsend', { text: v, id: HC.id || '', ctx: O.ctx ? O.ctx() : {}, photos: picks.data(), audio: vn || undefined }).then(function (j) {
        sb.disabled = pb.disabled = false; mb.disabled = !!vo.data(); if (!j || !j.ok) { toast('Not sent', (j && j.error) || 'try again'); return; }
        ta.value = ''; picks.clear(); vo.clear(); ta.style.height = ''; fresh = false; listing = false; er.textContent = 'Earlier'; HC.id = j.ticket.id; cur = j.ticket; draw(cur);
      }).catch(function () { sb.disabled = pb.disabled = false; mb.disabled = !!vo.data(); toast('No signal', 'not sent'); });
    };
    sb.addEventListener('click', send);
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    ta.addEventListener('input', function () { ta.style.height = ''; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; });
    HC.id = openId || null; HC.load = load; HC.redraw = function () { if (HC.el === w && !listing) draw(cur); }; draw(null); load();
    clearInterval(HC.tick); HC.tick = setInterval(function () { if (!document.hidden) load(); }, 15000);   /* 29 Nov: no reads while the tab is hidden; coming back reads at once (below) */
    setTimeout(function () { try { ta.focus(); } catch (e) {} }, 50);
    fitKb();
  }
  /* 12 Dec 2026: on a phone the chat fills the screen; when the keyboard opens (iPhone Safari keeps the page's height) the chat shrinks to the
     part of the screen left above it, so the box you type in and the newest message stay in view */
  function fitKb() {
    var vv = window.visualViewport, w = HC.el; if (!vv || !w) return;
    if (window.innerWidth > 760) { w.style.top = ''; w.style.height = ''; w.style.bottom = ''; return; }
    var full = Math.abs(vv.height - window.innerHeight) < 2 && vv.offsetTop === 0;
    w.style.top = full ? '' : vv.offsetTop + 'px'; w.style.height = full ? '' : vv.height + 'px'; w.style.bottom = full ? '' : 'auto';
    if (!full) { var bd = w.querySelector('.jvbody'); if (bd) bd.scrollTop = bd.scrollHeight; }
  }
  if (window.visualViewport && !window.__jvKb) { window.__jvKb = 1; window.visualViewport.addEventListener('resize', fitKb); window.visualViewport.addEventListener('scroll', fitKb); }
  function fromHash() { var m = /^#jarvis(?:\/(h[0-9]{14}[0-9a-f]{4}))?$/.exec(location.hash || ''); if (m) chat(m[1] || null); }
  window.JVChat = {
    mount: function (opts) { O = opts; O.seenKey = O.seenKey || 'jvSeen'; css(); fab(); fromHash(); if (!window.__jvHash) { window.__jvHash = 1; window.addEventListener('hashchange', fromHash); document.addEventListener('visibilitychange', function () { if (!document.hidden && HC.el && HC.load) HC.load(); }); } },
    open: function (id) { if (O) chat(id || null); },
    /* 2026-12-09 (J.A.R.V.I.S. in every app): the calls for an app whose API is one address with ?action=, JSON in and out, and a header of its
       own on a POST (X-Desk, X-OB, X-Hire): JVChat.mount(JVChat.plain(url, headers, {...the rest})) */
    plain: function (url, hdr, rest) {
      var u = function (a) { return url + (url.indexOf('?') < 0 ? '?' : '&') + 'action=' + encodeURIComponent(a); }, o = { call: function (a, b) {
        var h = { 'Content-Type': 'application/json' }; for (var k in (hdr || {})) h[k] = hdr[k];
        return fetch(u(a), b ? { method: 'POST', credentials: 'same-origin', headers: h, body: JSON.stringify(b) } : { credentials: 'same-origin' })
          .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'Something went wrong (' + r.status + ').' }; }); })
          .catch(function () { return { ok: false, error: 'No connection.' }; });
      }, fileUrl: function (id, n) { return u('jvfile') + '&id=' + encodeURIComponent(id) + '&f=' + encodeURIComponent(n); } };
      for (var x in (rest || {})) o[x] = rest[x]; return o;
    },
    unmount: function () { HC.brief = null; HC.briefP = null; HC.redraw = null; clearInterval(HC.dotTick); clearInterval(HC.tick); if (HC.voiceOff) HC.voiceOff(); if (HC.el) HC.el.remove(); HC.el = null; var b = document.getElementById('jvfab'); if (b) b.remove(); var g = document.getElementById('jvtag'); if (g) g.remove(); clearTimeout(HC.tagT); document.body.classList.remove('jvchat-on'); O = null; }
  };
})();
