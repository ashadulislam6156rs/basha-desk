// Marketing site এর static কপি (Claude Artifact / যেকোনো static hosting এর জন্য)।
//
//   npx next build && node scripts/export-marketing.mjs <out-dir>
//
// Next এর prerender করা HTML (.next/server/app/*.html) থেকে:
//  - Next/React এর সব <script> বাদ; animation, মেনু, ফর্ম চালায় নিচের ছোট vanilla JS (SITE_JS)
//  - CSS inline; fontsource @font-face বাদ দিয়ে একই font Google Fonts থেকে
//  - /_next/image ছবি → img/ এ নামানো ফাইল (Unsplash ও লোগো), কারণ বাইরের ছবির host ব্লক থাকতে পারে
//  - লিংক /features → features.html ইত্যাদি
// index.html: শুধু কনটেন্ট (Artifact নিজে doctype/head/body মোড়ায়); বাকি পেজ পূর্ণ HTML ডকুমেন্ট।
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = process.argv[2];
if (!OUT) {
  console.error("Usage: node scripts/export-marketing.mjs <out-dir>");
  process.exit(2);
}
const APP = join(ROOT, ".next/server/app");
const PAGES = { "/": "index", "/features": "features", "/pricing": "pricing", "/about": "about", "/contact": "contact" };
mkdirSync(join(OUT, "img"), { recursive: true });

// ---------- CSS ----------
const cssDir = join(ROOT, ".next/static/chunks");
const css = readdirSync(cssDir)
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(join(cssDir, f), "utf8"))
  .join("\n")
  .replace(/@font-face\s*\{[^}]*\}/g, "");

const FONTS =
  "https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@600;700;800&family=Hind+Siliguri:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400&display=swap";

const EXTRA_CSS = `
html, body { background: #f7faf9; }
/* স্থির অবস্থায় সব দৃশ্যমান (thumbnail/screenshot এ ফাঁকা নয়)। স্ক্রিনে ঢোকার ঠিক আগে
   .bd-play যোগ হয়ে keyframe animation চলে (fill: both, তাই delay তে লুকানো থাকে)। */
[data-reveal] { opacity: 1 !important; transform: none !important; filter: none !important; transition: none !important; }
[data-reveal].bd-play { animation: var(--bd-anim) var(--reveal-duration, 800ms) cubic-bezier(.22,1,.36,1) var(--reveal-delay, 0ms) both; }
[data-reveal="fade-up"] { --bd-anim: bd-fade-up; } [data-reveal="fade-down"] { --bd-anim: bd-fade-down; }
[data-reveal="fade-left"] { --bd-anim: bd-fade-left; } [data-reveal="fade-right"] { --bd-anim: bd-fade-right; }
[data-reveal="zoom-in"] { --bd-anim: bd-zoom-in; } [data-reveal="blur-in"] { --bd-anim: bd-blur-in; }
@keyframes bd-fade-up { from { opacity: 0; transform: translate3d(0, 40px, 0); } }
@keyframes bd-fade-down { from { opacity: 0; transform: translate3d(0, -40px, 0); } }
@keyframes bd-fade-left { from { opacity: 0; transform: translate3d(48px, 0, 0); } }
@keyframes bd-fade-right { from { opacity: 0; transform: translate3d(-48px, 0, 0); } }
@keyframes bd-zoom-in { from { opacity: 0; transform: scale(.9); } }
@keyframes bd-blur-in { from { opacity: 0; filter: blur(12px); transform: scale(1.02); } }
@media (prefers-reduced-motion: reduce) { [data-reveal].bd-play { animation: none; } }
a[href="#login"] { display: none !important; }
header.fixed { padding-top: env(safe-area-inset-top, 0px); }
.bd-drawer-overlay { position: fixed; inset: 0; z-index: 70; background: rgb(11 46 44 / .45); opacity: 0; transition: opacity .25s; }
.bd-drawer { position: fixed; top: 0; right: 0; bottom: 0; z-index: 71; width: min(20rem, 86vw); background: #fff; box-shadow: -20px 0 60px rgb(0 0 0 / .2);
  transform: translateX(100%); transition: transform .3s cubic-bezier(.22,1,.36,1); display: flex; flex-direction: column;
  padding: calc(env(safe-area-inset-top, 0px) + 1rem) max(1rem, env(safe-area-inset-right, 0px)) calc(env(safe-area-inset-bottom, 0px) + 1rem) 1rem; gap: .25rem; font-family: "Hind Siliguri", Inter, sans-serif; }
.bd-drawer.open { transform: none; } .bd-drawer-overlay.open { opacity: 1; }
.bd-drawer a { display: block; padding: .8rem 1rem; border-radius: .75rem; color: #0f1f1e; font-weight: 500; text-decoration: none; }
.bd-drawer a:hover { background: #edf4f2; }
.bd-drawer .bd-cta { margin-top: auto; background: #114f4d; color: #fff; text-align: center; font-weight: 700; }
.bd-drawer .bd-close { align-self: flex-end; border: 0; background: #edf4f2; border-radius: 999px; width: 2.5rem; height: 2.5rem; font-size: 1.4rem; cursor: pointer; color: #114f4d; }
.bd-result { margin-top: 1rem; border-radius: .9rem; background: #dcfce7; color: #14532d; padding: 1rem 1.1rem; font-size: .95rem; line-height: 1.6; }
.bd-result pre { white-space: pre-wrap; background: #fff; color: #0f1f1e; border-radius: .6rem; padding: .75rem; margin: .6rem 0; font-family: inherit; user-select: all; }
.bd-result button { border: 0; background: #114f4d; color: #fff; border-radius: 999px; padding: .5rem 1rem; font-weight: 600; cursor: pointer; }
.bd-error { color: #b42318; font-size: .875rem; margin-top: .35rem; }
`;

// ---------- Vanilla JS (Next/React ছাড়া) ----------
const SITE_JS = `
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var BN = "০১২৩৪৫৬৭৮৯";
  function bn(n) { return String(n).replace(/\\d/g, function (d) { return BN[+d]; }); }

  // Reveal: স্থির অবস্থায় দৃশ্যমান; নিচে থাকা অংশ স্ক্রিনে ঢোকার ঠিক আগে (+১৫%) animation চালায়
  var items = [].slice.call(document.querySelectorAll("[data-reveal]"));
  items.forEach(function (el) { el.setAttribute("data-shown", "true"); });
  var vh = window.innerHeight;
  var ahead = { rootMargin: "0px 0px 15% 0px", threshold: 0 };
  if (!reduce && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("bd-play"); io.unobserve(e.target); }
      });
    }, ahead);
    items.forEach(function (el) {
      var top = el.getBoundingClientRect().top;
      if (top < vh) el.classList.add("bd-play"); // প্রথম স্ক্রিন: লোডের সাথে সাথে
      else if (top > vh * 1.15) io.observe(el);  // অনেক নিচে: পরে
    });

    // সংখ্যা: স্ক্রিনে ঢোকার আগে ০ তে নেমে গুনে ওঠে
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        cio.unobserve(e.target);
        var el = e.target, to = +el.getAttribute("data-count-to"), sfx = el.getAttribute("data-count-suffix") || "", t0 = performance.now();
        el.textContent = bn(0) + sfx;
        (function tick(now) {
          var t = Math.min(1, Math.max(0, now - t0 - 250) / 1600);
          el.textContent = bn(Math.round(to * (1 - Math.pow(1 - t, 3)))) + sfx;
          if (t < 1) requestAnimationFrame(tick);
        })(t0);
      });
    }, ahead);
    document.querySelectorAll("[data-count-to]").forEach(function (el) {
      if (el.getBoundingClientRect().top > vh * 1.15) cio.observe(el);
    });
  }

  // Header: scroll করলে সাদা ঝাপসা পটভূমি
  var header = document.querySelector("header.fixed");
  if (header) {
    var bar = header.firstElementChild;
    var on = ["border-b", "border-border/70", "bg-white/85", "shadow-[0_8px_30px_-12px_rgb(17_79_77/0.25)]", "backdrop-blur-xl"];
    var sync = function () {
      var s = window.scrollY > 12;
      on.forEach(function (c) { header.classList.toggle(c, s); });
      header.classList.toggle("bg-transparent", !s);
      if (bar) { bar.classList.toggle("h-16", s); bar.classList.toggle("h-20", !s); }
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });

    // মোবাইল মেনু
    var btn = header.querySelector('button[aria-label="মেনু খুলুন"]');
    if (btn) {
      var overlay = document.createElement("div"); overlay.className = "bd-drawer-overlay"; overlay.hidden = true;
      var drawer = document.createElement("nav"); drawer.className = "bd-drawer"; drawer.setAttribute("aria-label", "মোবাইল মেনু"); drawer.hidden = true;
      var close = document.createElement("button"); close.className = "bd-close"; close.type = "button"; close.setAttribute("aria-label", "মেনু বন্ধ করুন"); close.textContent = "×";
      drawer.appendChild(close);
      header.querySelectorAll("nav a").forEach(function (a) { var c = a.cloneNode(true); c.removeAttribute("class"); drawer.appendChild(c); });
      var cta = document.createElement("a"); cta.href = "contact.html?topic=trial"; cta.className = "bd-cta"; cta.textContent = "ফ্রি শুরু করুন"; drawer.appendChild(cta);
      document.body.appendChild(overlay); document.body.appendChild(drawer);
      var setOpen = function (o) {
        if (o) { overlay.hidden = false; drawer.hidden = false; requestAnimationFrame(function () { overlay.classList.add("open"); drawer.classList.add("open"); }); close.focus(); }
        else { overlay.classList.remove("open"); drawer.classList.remove("open"); setTimeout(function () { overlay.hidden = true; drawer.hidden = true; }, 300); btn.focus(); }
      };
      btn.addEventListener("click", function () { setOpen(true); });
      close.addEventListener("click", function () { setOpen(false); });
      overlay.addEventListener("click", function () { setOpen(false); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !drawer.hidden) setOpen(false); });
    }
  }

  // যোগাযোগ ফর্ম: কোথাও পাঠায় না; গুছিয়ে copy করার মতো করে দেখায়
  var form = document.querySelector("form");
  var nameEl = document.getElementById("c-name");
  if (form && nameEl) {
    var q = new URLSearchParams(location.search);
    var topic = q.get("topic"); if (topic) { var r = form.querySelector('input[name="topic"][value="' + topic + '"]'); if (r) r.checked = true; }
    var plan = q.get("plan"); var sel = document.getElementById("c-plan"); if (plan && sel) sel.value = plan;
    var errs = [];
    var showErr = function (el, msg) { var p = document.createElement("p"); p.className = "bd-error"; p.textContent = msg; el.setAttribute("aria-invalid", "true"); el.parentNode.appendChild(p); errs.push(p); };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      errs.forEach(function (p) { p.remove(); }); errs = [];
      form.querySelectorAll("[aria-invalid]").forEach(function (el) { el.removeAttribute("aria-invalid"); });
      var phone = document.getElementById("c-phone"), email = document.getElementById("c-email");
      var ok = true;
      if (nameEl.value.trim().length < 2) { showErr(nameEl, "নাম লিখুন"); ok = false; }
      if (!/^(\\+?88)?0?1[3-9]\\d{8}$/.test(phone.value.replace(/[\\s-]/g, ""))) { showErr(phone, "সঠিক মোবাইল নম্বর দিন (যেমন 01712345678)"); ok = false; }
      if (email.value.trim() && !/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email.value.trim())) { showErr(email, "সঠিক ইমেইল দিন"); ok = false; }
      if (!ok) return;
      var t = form.querySelector('input[name="topic"]:checked');
      var lines = ["নাম: " + nameEl.value.trim(), "মোবাইল: " + phone.value.trim()];
      if (email.value.trim()) lines.push("ইমেইল: " + email.value.trim());
      if (t) lines.push("বিষয়: " + t.parentNode.textContent.trim());
      if (sel) lines.push("প্যাকেজ: " + sel.options[sel.selectedIndex].text);
      var units = document.getElementById("c-units"); if (units && units.value.trim()) lines.push("ইউনিট সংখ্যা: " + units.value.trim());
      var msg = document.getElementById("c-msg"); if (msg && msg.value.trim()) lines.push("", msg.value.trim());
      var old = form.querySelector(".bd-result"); if (old) old.remove();
      var box = document.createElement("div"); box.className = "bd-result"; box.setAttribute("role", "status");
      box.innerHTML = "<strong>এটি ডেমো সাইট, বার্তাটি কোথাও পাঠানো হয়নি।</strong> নিচের লেখা কপি করে " + ${JSON.stringify("__EMAIL__")} + " এ ইমেইল করুন বা " + ${JSON.stringify("__PHONE__")} + " এ কল করুন।";
      var pre = document.createElement("pre"); pre.textContent = lines.join("\\n"); box.appendChild(pre);
      var copy = document.createElement("button"); copy.type = "button"; copy.textContent = "কপি করুন";
      copy.addEventListener("click", function () {
        var done = function () { copy.textContent = "কপি হয়েছে"; };
        var sel2 = function () { var rg = document.createRange(); rg.selectNodeContents(pre); var s = getSelection(); s.removeAllRanges(); s.addRange(rg); copy.textContent = "লেখা সিলেক্ট হয়েছে, Ctrl+C চাপুন"; };
        try { navigator.clipboard.writeText(pre.textContent).then(done, sel2); } catch (_) { sel2(); }
      });
      box.appendChild(copy);
      form.appendChild(box);
      box.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    });
  }
})();
`;

// ---------- ছবি ----------
const images = new Map(); // next/image url → local path
async function localImage(raw) {
  const url = decodeURIComponent(raw);
  if (images.has(url)) return images.get(url);
  let file;
  const m = url.match(/images\.unsplash\.com\/photo-([\w-]+)/);
  if (m) {
    file = `img/${m[1]}.jpg`;
    if (!existsSync(join(OUT, file))) {
      const res = await fetch(`https://images.unsplash.com/photo-${m[1]}?auto=format&fit=crop&w=1400&q=72&fm=jpg`);
      if (!res.ok) throw new Error(`Unsplash ${m[1]}: ${res.status}`);
      writeFileSync(join(OUT, file), Buffer.from(await res.arrayBuffer()));
    }
  } else if (url.startsWith("/")) {
    file = `img/${url.split("/").pop()}`;
    copyFileSync(join(ROOT, "public", url), join(OUT, file));
  } else throw new Error(`Unknown image ${url}`);
  images.set(url, file);
  return file;
}

function rewriteLinks(html) {
  return html.replace(/href="(\/[^"]*)"/g, (_, href) => {
    const [pathAndQuery, hash = ""] = href.split("#");
    const [path, query = ""] = pathAndQuery.split("?");
    if (path === "/login") return 'href="#login"';
    const page = PAGES[path || "/"];
    if (!page) return `href="${href}"`;
    return `href="${page}.html${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}"`;
  });
}

for (const [route, name] of Object.entries(PAGES)) {
  const src = readFileSync(join(APP, `${name}.html`), "utf8");
  const title = (src.match(/<title>([\s\S]*?)<\/title>/) ?? [])[1] ?? "Basha Desk";
  const desc = (src.match(/<meta name="description" content="([^"]*)"/) ?? [])[1] ?? "";
  let body = (src.match(/<body[^>]*>([\s\S]*)<\/body>/) ?? [])[1] ?? "";

  body = body
    .replace(/<script\b[\s\S]*?<\/script>/g, "")
    .replace(/<link\b[^>]*>/g, "")
    .replace(/<noscript>[\s\S]*?<\/noscript>/g, "")
    .replace(/\s(?:srcSet|srcset|imageSrcSet)="[^"]*"/g, "");
  const srcs = [...body.matchAll(/src="\/_next\/image\?url=([^"&]+)[^"]*"/g)];
  for (const [, enc] of srcs) await localImage(enc);
  body = body.replace(/src="\/_next\/image\?url=([^"&]+)[^"]*"/g, (_, enc) => `src="${images.get(decodeURIComponent(enc))}"`);
  body = rewriteLinks(body);
  if (/\/_next\//.test(body)) console.warn(`⚠ ${name}: /_next/ reference left`);

  const js = SITE_JS.replace('"__EMAIL__"', JSON.stringify("hello@bashadesk.com")).replace('"__PHONE__"', JSON.stringify("+880 1XXX-XXXXXX"));
  const head = `<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<style>${css}\n${EXTRA_CSS}</style>`;
  const content = `<div class="min-h-full flex flex-col antialiased">${body}</div>\n<script>${js}</script>`;

  const html =
    name === "index"
      ? `${head}\n${content}\n` // Artifact নিজে doctype/head/body মোড়ায়
      : `<!doctype html>\n<html lang="bn">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${head}\n</head>\n<body style="margin:0">\n${content}\n</body>\n</html>\n`;
  writeFileSync(join(OUT, `${name}.html`), html);
  console.log(`✔ ${name}.html (${(html.length / 1024).toFixed(0)} KB)`);
}
console.log(`✔ ${images.size} ছবি → ${join(OUT, "img")}`);
