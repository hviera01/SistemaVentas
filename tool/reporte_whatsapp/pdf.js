const path = require('path');
const PDFDocument = require('pdfkit');

const LOGO = path.join(__dirname, 'logo.png');
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function formatearMoneda(valor) {
  const monto = Math.round((valor + Number.EPSILON) * 100) / 100;
  const texto = Math.abs(monto).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${monto < 0 ? '-' : ''}L. ${texto}`;
}

function formatearFecha(fecha) {
  return fecha.toLocaleDateString('es-HN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fechaLarga(fecha) {
  return `${fecha.getDate()} ${MESES[fecha.getMonth()]} ${fecha.getFullYear()}`;
}

function porcentaje(parte, total) {
  if (!total) return '—';
  return `${((parte / total) * 100).toFixed(1)}%`;
}

const C = {
  marca: '#D7262E',
  tinta: '#1C1B1F',
  suave: '#6E6A66',
  tenue: '#A39E98',
  linea: '#E4E0DB',
  banda: '#F6F3EF',
  verde: '#1E7B45',
  rojo: '#C0262D',
  costo: '#3A3633',
  gasto: '#E0A526',
};

const ANCHO = 612;
const ALTO = 792;
const M = 44;
const UTIL = ANCHO - M * 2;
const LIMITE = ALTO - 56;

function generarPdfReporte({ titulo, reporte }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 0, bufferPages: true });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const t = (texto, x, y, o = {}) => {
      doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || 10).fillColor(o.color || C.tinta);
      doc.text(texto, x, y, { lineBreak: false, width: o.width, align: o.align || 'left', characterSpacing: o.spacing || 0 });
    };
    const linea = (x1, y1, x2, color = C.linea, grosor = 0.8) => {
      doc.moveTo(x1, y1).lineTo(x2, y1).lineWidth(grosor).strokeColor(color).stroke();
    };

    let y = 0;

    function cabecera() {
      doc.rect(0, 0, ANCHO, 6).fill(C.marca);
      doc.image(LOGO, M - 4, 22, { height: 74 });
      t('REPORTE FINANCIERO', M, 34, { size: 8.5, bold: true, color: C.marca, spacing: 2, width: UTIL, align: 'right' });
      t(titulo.replace('Reporte financiero ', '').replace(/^./, (l) => l.toUpperCase()), M, 48, { size: 24, bold: true, width: UTIL, align: 'right' });
      t(`${fechaLarga(reporte.inicio)}  —  ${fechaLarga(reporte.fin)}`, M, 78, { size: 10, color: C.suave, width: UTIL, align: 'right' });
      linea(M, 108, M + UTIL, C.tinta, 1.2);
      y = 124;
    }

    function nuevaPagina() {
      doc.addPage({ size: 'LETTER', margin: 0 });
      doc.rect(0, 0, ANCHO, 6).fill(C.marca);
      y = 40;
    }

    function asegurar(alto) {
      if (y + alto > LIMITE) nuevaPagina();
    }

    function seccion(numero, nombre) {
      asegurar(60);
      t(numero, M, y, { size: 10, bold: true, color: C.marca });
      t(nombre.toUpperCase(), M + 24, y, { size: 10, bold: true, spacing: 1.6 });
      linea(M, y + 18, M + UTIL, C.linea);
      y += 28;
    }

    cabecera();

    // ---------- 01 VENTAS ----------
    seccion('01', 'Ventas');

    t('Total de ventas', M, y, { size: 9.5, color: C.suave });
    t(formatearMoneda(reporte.ventasPeriodo), M, y + 14, { size: 30, bold: true });
    t(`${reporte.cantidadVentas} facturas`, M, y + 50, { size: 9.5, color: C.suave });

    const neta = reporte.utilidadNeta;
    const colorNeta = neta < 0 ? C.rojo : C.verde;
    t('Margen neto', M, y, { size: 9.5, color: C.suave, width: UTIL, align: 'right' });
    t(porcentaje(neta, reporte.ventasPeriodo), M, y + 14, { size: 30, bold: true, color: colorNeta, width: UTIL, align: 'right' });
    t('de cada lempira vendido', M, y + 50, { size: 9.5, color: C.suave, width: UTIL, align: 'right' });
    y += 70;

    const partes = [
      { valor: Math.max(reporte.costoVentas, 0), color: C.costo, nombre: 'Costo' },
      { valor: Math.max(reporte.gastosPeriodo, 0), color: C.gasto, nombre: 'Gastos' },
      { valor: Math.max(neta, 0), color: C.verde, nombre: 'Utilidad neta' },
    ];
    const base = Math.max(reporte.ventasPeriodo, partes.reduce((s, p) => s + p.valor, 0));
    if (base > 0) {
      let x = M;
      for (const p of partes) {
        const w = (p.valor / base) * UTIL;
        if (w > 0) doc.rect(x, y, w, 10).fill(p.color);
        x += w;
      }
      if (x < M + UTIL) doc.rect(x, y, M + UTIL - x, 10).fill(C.banda);
      let xl = M;
      for (const p of partes) {
        doc.rect(xl, y + 20, 7, 7).fill(p.color);
        const etiqueta = `${p.nombre} ${porcentaje(p.valor, reporte.ventasPeriodo)}`;
        t(etiqueta, xl + 12, y + 19.5, { size: 8.5, color: C.suave });
        xl += 12 + doc.widthOfString(etiqueta) + 22;
      }
      y += 38;
    }

    const filasVentas = [
      { signo: '', nombre: 'Total de ventas', valor: reporte.ventasPeriodo, pct: '100%' },
      { signo: '-', nombre: 'Costo de lo vendido', valor: reporte.costoVentas, pct: porcentaje(reporte.costoVentas, reporte.ventasPeriodo) },
      { signo: '=', nombre: 'Utilidad bruta', valor: reporte.utilidadBruta, pct: porcentaje(reporte.utilidadBruta, reporte.ventasPeriodo), total: true },
      { signo: '-', nombre: `Gastos (${reporte.cantidadGastos})`, valor: reporte.gastosPeriodo, pct: porcentaje(reporte.gastosPeriodo, reporte.ventasPeriodo) },
      { signo: '=', nombre: 'Utilidad neta', valor: neta, pct: porcentaje(neta, reporte.ventasPeriodo), final: true },
    ];
    t('CONCEPTO', M + 24, y, { size: 7.5, bold: true, color: C.tenue, spacing: 1.2 });
    t('MONTO', M, y, { size: 7.5, bold: true, color: C.tenue, spacing: 1.2, width: UTIL - 80, align: 'right' });
    t('% VENTAS', M, y, { size: 7.5, bold: true, color: C.tenue, spacing: 1.2, width: UTIL - 10, align: 'right' });
    y += 16;
    for (const f of filasVentas) {
      const alto = f.final ? 32 : 24;
      if (f.final) doc.rect(M, y, UTIL, alto).fill(C.tinta);
      else if (f.total) doc.rect(M, y, UTIL, alto).fill(C.banda);
      const ty = y + (alto - 11) / 2;
      const colorTexto = f.final ? '#FFFFFF' : C.tinta;
      const colorValor = f.final ? (neta < 0 ? '#FF8A8F' : '#7EE2A8') : C.tinta;
      t(f.signo, M + 10, ty, { size: 11, bold: true, color: f.final ? '#FFFFFF' : C.marca });
      t(f.nombre, M + 24, ty, { size: f.final ? 12 : 10.5, bold: f.total || f.final, color: colorTexto });
      t(formatearMoneda(f.valor), M, ty, { size: f.final ? 13 : 10.5, bold: f.total || f.final, color: colorValor, width: UTIL - 80, align: 'right' });
      t(f.pct, M, ty, { size: 9.5, color: f.final ? '#CFCAC4' : C.suave, width: UTIL - 10, align: 'right' });
      if (!f.total && !f.final) linea(M, y + alto, M + UTIL);
      y += alto;
    }
    y += 24;

    // ---------- 02 COMPRAS ----------
    seccion('02', 'Compras');
    const anchoCol = (UTIL - 20) / 2;
    const columnas = [
      { nombre: 'Al contado', cantidad: reporte.cantidadComprasContado, monto: reporte.comprasContado },
      { nombre: 'Al crédito', cantidad: reporte.cantidadComprasCredito, monto: reporte.comprasCredito },
    ];
    columnas.forEach((col, i) => {
      const x = M + i * (anchoCol + 20);
      doc.rect(x, y, 3, 62).fill(i === 0 ? C.tinta : C.marca);
      t(col.nombre.toUpperCase(), x + 14, y + 2, { size: 8.5, bold: true, color: C.suave, spacing: 1.2 });
      t(formatearMoneda(col.monto), x + 14, y + 18, { size: 19, bold: true });
      t(`${col.cantidad} ${col.cantidad === 1 ? 'compra' : 'compras'}  ·  ${porcentaje(col.monto, reporte.comprasPeriodo)} del total`, x + 14, y + 46, { size: 9, color: C.suave });
    });
    y += 72;
    linea(M, y, M + UTIL, C.tinta, 1.2);
    y += 12;
    t('Total de compras', M, y, { size: 12, bold: true });
    t(`${reporte.cantidadCompras} ${reporte.cantidadCompras === 1 ? 'compra' : 'compras'}`, M + 120, y + 1.5, { size: 9.5, color: C.suave });
    t(formatearMoneda(reporte.comprasPeriodo), M, y - 1, { size: 14, bold: true, width: UTIL, align: 'right' });
    y += 34;

    // ---------- 03 ABONOS A PROVEEDORES ----------
    seccion('03', 'Abonos a proveedores');
    const lista = reporte.abonosPorProveedor;
    if (lista.length === 0) {
      t('Sin abonos a proveedores en este periodo.', M, y, { size: 10, color: C.suave });
      y += 30;
    } else {
      const encabezadoTabla = () => {
        t('PROVEEDOR', M + 10, y, { size: 7.5, bold: true, color: C.tenue, spacing: 1.2 });
        t('ABONOS', M, y, { size: 7.5, bold: true, color: C.tenue, spacing: 1.2, width: UTIL - 230, align: 'right' });
        t('PARTICIPACIÓN', M + UTIL - 210, y, { size: 7.5, bold: true, color: C.tenue, spacing: 1.2 });
        t('MONTO', M, y, { size: 7.5, bold: true, color: C.tenue, spacing: 1.2, width: UTIL - 10, align: 'right' });
        y += 16;
      };
      encabezadoTabla();
      const mayor = lista[0].total || 1;
      lista.forEach((a, i) => {
        if (y + 26 > LIMITE) {
          nuevaPagina();
          encabezadoTabla();
        }
        if (i % 2 === 0) doc.rect(M, y, UTIL, 26).fill(C.banda);
        const ty = y + 8;
        doc.font('Helvetica').fontSize(10);
        let nombre = a.proveedor;
        while (doc.widthOfString(nombre) > UTIL - 300 && nombre.length > 4) nombre = `${nombre.slice(0, -2)}…`;
        t(nombre, M + 10, ty, { size: 10 });
        t(String(a.cantidad), M, ty, { size: 10, color: C.suave, width: UTIL - 230, align: 'right' });
        const anchoBarra = 80 * (a.total / mayor);
        doc.rect(M + UTIL - 210, ty + 2, 80, 6).fill(C.linea);
        doc.rect(M + UTIL - 210, ty + 2, Math.max(anchoBarra, 1.5), 6).fill(C.marca);
        t(porcentaje(a.total, reporte.totalAbonosProveedores), M + UTIL - 124, ty, { size: 8.5, color: C.suave });
        t(formatearMoneda(a.total), M, ty, { size: 10, bold: true, width: UTIL - 10, align: 'right' });
        y += 26;
      });
      asegurar(40);
      linea(M, y, M + UTIL, C.tinta, 1.2);
      y += 12;
      t('Total abonado', M + 10, y, { size: 12, bold: true });
      t(`${reporte.cantidadAbonos} abonos · ${lista.length} ${lista.length === 1 ? 'proveedor' : 'proveedores'}`, M + 110, y + 1.5, { size: 9.5, color: C.suave });
      t(formatearMoneda(reporte.totalAbonosProveedores), M, y - 1, { size: 14, bold: true, color: C.marca, width: UTIL - 10, align: 'right' });
      y += 30;
    }

    const rango = doc.bufferedPageRange();
    const ahora = new Date();
    const generado = `Generado el ${formatearFecha(ahora)} a las ${ahora.toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' })}`;
    for (let i = rango.start; i < rango.start + rango.count; i++) {
      doc.switchToPage(i);
      linea(M, ALTO - 44, M + UTIL);
      t('SUPER COLOR  ·  LA DECISIÓN CORRECTA', M, ALTO - 34, { size: 7.5, bold: true, color: C.tenue, spacing: 1.2 });
      t(`${generado}   ·   Pág. ${i + 1} de ${rango.count}`, M, ALTO - 34, { size: 7.5, color: C.tenue, width: UTIL, align: 'right' });
    }
    doc.end();
  });
}

module.exports = { generarPdfReporte, formatearMoneda, formatearFecha };
