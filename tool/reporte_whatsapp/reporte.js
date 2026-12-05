// Replica en Node (para poder correr aparte de la app de Flutter) el mismo
// cálculo que ya hace ReporteFinancieroRepository.obtenerReporte en Dart:
// mismos filtros (estado Activa, sin cotizaciones), mismas colecciones.
const { consultarPorRangoFecha } = require('./firestore');

const suma = (lista, fn) => lista.reduce((s, x) => s + (fn(x) || 0), 0);

async function calcularReporte(inicio, finInclusive) {
  const [ventas, compras, detalle, egresos, abonosCompra] = await Promise.all([
    consultarPorRangoFecha({ coleccion: 'ventas', campoFecha: 'fechaRegistro', inicio, fin: finInclusive }),
    consultarPorRangoFecha({ coleccion: 'compras', campoFecha: 'fechaRegistro', inicio, fin: finInclusive }),
    consultarPorRangoFecha({ coleccion: 'detalle', campoFecha: 'fecha', inicio, fin: finInclusive, collectionGroup: true }),
    consultarPorRangoFecha({ coleccion: 'egresos', campoFecha: 'fecha', inicio, fin: finInclusive }),
    consultarPorRangoFecha({ coleccion: 'abonosCompra', campoFecha: 'fecha', inicio, fin: finInclusive, collectionGroup: true }),
  ]);

  const ventasValidas = ventas.filter((v) => v.estado === 'Activa' && v.tipoDocumento !== 'Cotizacion');
  const comprasValidas = compras.filter((c) => c.estado === 'Activa');
  const comprasCredito = comprasValidas.filter((c) => c.condicion === 'Credito');
  const comprasContado = comprasValidas.filter((c) => c.condicion !== 'Credito');

  // detalle es collectionGroup: cada doc trae _segments tipo
  // ['ventas', '{idVenta}', 'detalle', '{idItem}']. Solo interesan los de
  // ventas válidas para el costo de lo vendido, igual que en Dart.
  const idsVentasValidas = new Set(ventasValidas.map((v) => v.id));
  const itemsVenta = detalle.filter((d) => d._segments[0] === 'ventas' && idsVentasValidas.has(d._segments[1]));

  const ventasPeriodo = suma(ventasValidas, (v) => v.totalAPagar);
  const costoVentas = suma(itemsVenta, (i) => (i.precioCompraUsado || 0) * (i.cantidad || 0));
  const utilidadBruta = ventasPeriodo - costoVentas;
  const gastosPeriodo = suma(egresos, (e) => e.monto);
  const utilidadNeta = utilidadBruta - gastosPeriodo;

  const porProveedor = new Map();
  for (const a of abonosCompra) {
    const proveedor = (a.nombreProveedor || 'N/A').trim();
    const actual = porProveedor.get(proveedor) || { total: 0, cantidad: 0 };
    actual.total += a.montoAbonado || 0;
    actual.cantidad += 1;
    porProveedor.set(proveedor, actual);
  }
  const abonosPorProveedor = [...porProveedor.entries()]
    .map(([proveedor, { total, cantidad }]) => ({ proveedor, total, cantidad }))
    .sort((a, b) => b.total - a.total);

  return {
    inicio,
    fin: finInclusive,
    cantidadVentas: ventasValidas.length,
    ventasPeriodo,
    costoVentas,
    utilidadBruta,
    gastosPeriodo,
    cantidadGastos: egresos.length,
    utilidadNeta,
    cantidadComprasContado: comprasContado.length,
    comprasContado: suma(comprasContado, (c) => c.totalAPagar),
    cantidadComprasCredito: comprasCredito.length,
    comprasCredito: suma(comprasCredito, (c) => c.totalAPagar),
    cantidadCompras: comprasValidas.length,
    comprasPeriodo: suma(comprasValidas, (c) => c.totalAPagar),
    totalAbonosProveedores: suma(abonosCompra, (a) => a.montoAbonado),
    cantidadAbonos: abonosCompra.length,
    abonosPorProveedor,
  };
}

module.exports = { calcularReporte };
