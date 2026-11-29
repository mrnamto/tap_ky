// Quét stories/, tạo dist/ (web + stories + index.json). Không cần cài thư viện.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'stories'), OUT = path.join(ROOT, 'dist');
const fm = t => { const m = t.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/); const d = {};
  if (!m) return { d, body: t };
  m[1].split(/\r?\n/).forEach(l => { const i = l.indexOf(':'); if (i > 0) d[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^["']|["']$/g, ''); });
  return { d, body: m[2] }; };
const when = f => { try { const t = cp.execSync(`git log -1 --format=%ct -- "${f}"`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); if (t) return +t * 1000; } catch (e) {} return fs.statSync(f).mtimeMs; };

// Đếm chữ: mỗi từ cách nhau bởi khoảng trắng (như Word). Bỏ tiêu đề #, ảnh, dòng ---, thẻ @ten và ký hiệu * >.
const countWords = body => body.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^#|^!\[|^(-{3,}|\*{3,}|\* \* \*)$/.test(l))
  .map(l => l.replace(/^@[\w-]+\s+/, '').replace(/[*>]/g, ' ')).join(' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'web'), OUT, { recursive: true });
fs.cpSync(SRC, path.join(OUT, 'stories'), { recursive: true });

const stories = [];
for (const slug of fs.readdirSync(SRC)) {
  const dir = path.join(SRC, slug);
  if (!fs.statSync(dir).isDirectory()) continue;
  const infoPath = path.join(dir, 'info.md');
  const info = fs.existsSync(infoPath) ? fm(fs.readFileSync(infoPath, 'utf8')) : { d: {}, body: '' };
  const files = fs.readdirSync(dir).filter(f => /^\d.*\.(md|txt)$/i.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  let updated = 0;
  const chapters = files.map(f => {
    const p = path.join(dir, f), c = fm(fs.readFileSync(p, 'utf8'));
    const h = c.body.match(/^\s*#\s+(.+)$/m);
    updated = Math.max(updated, when(p));
    return { file: f, n: parseInt(f, 10), words: countWords(c.body), title: c.d.title || (h && h[1].trim()) || f.replace(/^\d+[-_ ]*/, '').replace(/\.\w+$/, '').replace(/[-_]/g, ' ') };
  });
  // Arc: trong info.md ghi  arc.1: Tên arc | 1-10   (chương 1 đến 10; "11-" nghĩa là từ chương 11 đến hết)
  const arcs = Object.keys(info.d).filter(k => /^arc\.\S+$/i.test(k)).sort((a, b) => parseFloat(a.slice(4)) - parseFloat(b.slice(4)) || a.localeCompare(b)).map(k => {
    let range = '', title = '';
    for (const p of info.d[k].split('|').map(x => x.trim())) { if (/^\d+\s*([-–—]\s*\d*)?$/.test(p)) range = p; else title = p; }
    const m = range.match(/^(\d+)\s*(?:([-–—])\s*(\d*))?$/);
    return { id: k.slice(4), title, from: m ? +m[1] : 0, to: m ? (m[2] ? (m[3] ? +m[3] : null) : +m[1]) : null };
  });
  if (arcs.length) { chapters.forEach(c => { const a = arcs.find(a => c.n >= a.from && (a.to == null || c.n <= a.to)); c.arc = a ? a.id : ''; });
    const lone = chapters.filter(c => !c.arc).map(c => c.n); if (lone.length) console.warn('  [' + slug + '] chương chưa thuộc arc nào: ' + lone.join(', ')); }
  stories.push({ slug, ...info.d, arcs, words: chapters.reduce((n, c) => n + c.words, 0), desc: info.d.desc || info.body.trim(), chapters, updated });
}
stories.sort((a, b) => b.updated - a.updated);
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ site, stories }));
console.log(`OK: ${stories.length} truyện, ${stories.reduce((n, s) => n + s.chapters.length, 0)} chương`);
