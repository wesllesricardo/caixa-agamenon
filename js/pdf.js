// Gerador de PDF próprio (sem internet, sem bibliotecas externas).
const PDF = (() => {
  // Larguras da fonte Helvetica (caracteres 32..126), em milésimos.
  const W = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const cw = (c, bold) => {
    const code = c.charCodeAt(0);
    let w = code >= 32 && code <= 126 ? W[code - 32] : (code >= 192 && code <= 222 ? 700 : 556);
    return bold ? w * 1.06 : w;
  };
  const width = (s, size, bold) => { let t = 0; for (const c of s) t += cw(c, bold); return t * size / 1000; };
  const clean = (s) => String(s ?? '')
    .replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    .replace(/…/g, '...').replace(/[•·]/g, '-').replace(/ /g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, '?');
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const rgb = (hex) => { hex = hex.replace('#', ''); return [0, 2, 4].map(i => (parseInt(hex.substr(i, 2), 16) / 255).toFixed(3)).join(' '); };
  const f = (n) => Number(n).toFixed(2);

  class Doc {
    constructor() { this.pages = []; this.W = 595; this.H = 842; this.newPage(); }
    newPage() { this.cur = []; this.pages.push(this.cur); }
    text(x, y, s, o = {}) {
      s = clean(s);
      const size = o.size || 10, bold = !!o.bold;
      if (o.max && width(s, size, bold) > o.max) {
        while (s.length > 1 && width(s + '...', size, bold) > o.max) s = s.slice(0, -1);
        s = s.trimEnd() + '...';
      }
      let tx = x;
      if (o.align === 'right') tx = x - width(s, size, bold);
      else if (o.align === 'center') tx = x - width(s, size, bold) / 2;
      this.cur.push(`BT ${rgb(o.color || '#1F1B16')} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${f(tx)} ${f(this.H - y)} Td (${esc(s)}) Tj ET`);
    }
    rect(x, y, w, h, fill) { this.cur.push(`${rgb(fill)} rg ${f(x)} ${f(this.H - y - h)} ${f(w)} ${f(h)} re f`); }
    line(x1, y1, x2, y2, color = '#D9D3CA', w = 0.6) {
      this.cur.push(`${rgb(color)} RG ${w} w ${f(x1)} ${f(this.H - y1)} m ${f(x2)} ${f(this.H - y2)} l S`);
    }
    blob() {
      const objs = [];
      objs[0] = '<< /Type /Catalog /Pages 2 0 R >>';
      objs[2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
      objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
      const kids = [];
      this.pages.forEach((p, i) => {
        const pid = 5 + i * 2, cid = 6 + i * 2;
        kids.push(pid + ' 0 R');
        const stream = p.join('\n');
        objs[pid - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.W} ${this.H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cid} 0 R >>`;
        objs[cid - 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
      });
      objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${this.pages.length} >>`;
      let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
      const offs = [];
      objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
      out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
      return new Blob([bytes], { type: 'application/pdf' });
    }
  }

  const ACCENT = '#B8321F', INK = '#1F1B16', MUTED = '#6B645B', ZEBRA = '#F6F2EC';

  // Montador de relatório com quebra de página automática.
  class Report {
    constructor(brand, title, subtitle) {
      this.d = new Doc(); this.m = 40; this.y = 0; this.brand = brand; this.title = title;
      const d = this.d;
      d.rect(0, 0, 595, 78, ACCENT);
      d.text(40, 32, brand, { size: 11, bold: true, color: '#FFE9D6' });
      d.text(40, 56, title, { size: 18, bold: true, color: '#FFFFFF' });
      if (subtitle) d.text(555, 56, subtitle, { size: 9, color: '#FFE9D6', align: 'right' });
      this.y = 104;
    }
    ensure(h) {
      if (this.y + h > 800) {
        this.d.newPage(); this.y = 40;
        this.d.text(40, this.y, `${this.brand} - ${this.title}`, { size: 8, color: MUTED });
        this.y += 20;
      }
    }
    h2(t) {
      this.ensure(44); this.y += 8;
      this.d.text(40, this.y, t, { size: 12, bold: true, color: ACCENT });
      this.y += 7; this.d.line(40, this.y, 555, this.y, '#E3DCD2', 0.8); this.y += 16;
    }
    note(t, o = {}) { this.ensure(16); this.d.text(40, this.y, t, { size: 9, color: o.color || MUTED, bold: o.bold }); this.y += 14; }
    // Blocos de destaque (KPIs): [{label, value}]
    stats(items) {
      const per = 4, gap = 8, w = (515 - gap * (per - 1)) / per, h = 46;
      for (let i = 0; i < items.length; i += per) {
        this.ensure(h + 8);
        items.slice(i, i + per).forEach((it, j) => {
          const x = 40 + j * (w + gap);
          this.d.rect(x, this.y, w, h, ZEBRA);
          this.d.text(x + 10, this.y + 16, it.label, { size: 8, color: MUTED, max: w - 16 });
          this.d.text(x + 10, this.y + 35, it.value, { size: 13, bold: true, color: it.color || INK, max: w - 16 });
        });
        this.y += h + gap;
      }
      this.y += 6;
    }
    // Linhas chave/valor
    kv(rows) {
      rows.forEach(([k, v, o = {}]) => {
        this.ensure(18);
        if (o.strong) this.d.rect(40, this.y - 12, 515, 18, ZEBRA);
        this.d.text(48, this.y, k, { size: 10, bold: o.strong, color: o.strong ? INK : '#3B352E' });
        this.d.text(547, this.y, v, { size: 10, bold: o.strong, align: 'right', color: o.color || INK });
        this.y += 18;
      });
      this.y += 6;
    }
    // Tabela: cols [{t, w, a}] ; rows [[...]] ; opts.total = [...]
    table(cols, rows, opts = {}) {
      const total = cols.reduce((s, c) => s + c.w, 0);
      const scale = 515 / total;
      const cs = cols.map(c => ({ ...c, w: c.w * scale }));
      const head = () => {
        this.d.rect(40, this.y - 12, 515, 18, INK);
        let x = 40;
        cs.forEach(c => {
          const tx = c.a === 'right' ? x + c.w - 6 : x + 6;
          this.d.text(tx, this.y, c.t, { size: 8.5, bold: true, color: '#FFFFFF', align: c.a === 'right' ? 'right' : 'left' });
          x += c.w;
        });
        this.y += 18;
      };
      this.ensure(40); head();
      if (!rows.length) { this.d.text(46, this.y, opts.empty || 'Nenhum registro.', { size: 9, color: MUTED }); this.y += 18; }
      rows.forEach((r, i) => {
        if (this.y + 18 > 800) { this.ensure(999); head(); }
        if (i % 2 === 1) this.d.rect(40, this.y - 12, 515, 18, ZEBRA);
        let x = 40;
        cs.forEach((c, j) => {
          const tx = c.a === 'right' ? x + c.w - 6 : x + 6;
          this.d.text(tx, this.y, r[j], { size: 8.5, align: c.a === 'right' ? 'right' : 'left', max: c.w - 10, color: INK });
          x += c.w;
        });
        this.y += 18;
      });
      if (opts.total) {
        this.ensure(20);
        this.d.line(40, this.y - 12, 555, this.y - 12, INK, 0.8);
        let x = 40;
        cs.forEach((c, j) => {
          const tx = c.a === 'right' ? x + c.w - 6 : x + 6;
          if (opts.total[j] != null) this.d.text(tx, this.y + 1, opts.total[j], { size: 9, bold: true, align: c.a === 'right' ? 'right' : 'left' });
          x += c.w;
        });
        this.y += 20;
      }
      this.y += 8;
    }
    save(filename) {
      const n = this.d.pages.length;
      const stamp = new Date().toLocaleString('pt-BR');
      this.d.pages.forEach((p, i) => {
        this.d.cur = p;
        this.d.line(40, 815, 555, 815, '#E3DCD2', 0.6);
        this.d.text(40, 828, `Gerado em ${stamp}`, { size: 7.5, color: MUTED });
        this.d.text(555, 828, `Página ${i + 1} de ${n}`, { size: 7.5, color: MUTED, align: 'right' });
      });
      const blob = this.d.blob();
      if (window.saveFile) return window.saveFile(blob, filename);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  }
  return { Report };
})();
