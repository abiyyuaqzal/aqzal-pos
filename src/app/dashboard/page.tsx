"use client";

import Link from "next/link";
import { AlertTriangle, Boxes, Package, ReceiptText, ShoppingBag, TrendingUp } from "lucide-react";
import { useApp } from "@/context/app-context";
import { formatDateTime, formatRupiah, zonedDateParts } from "@/lib/format";

export default function DashboardPage() {
  const { products, sales } = useApp();
  const activeSales = sales.filter((sale) => sale.status === "COMPLETED");
  const today = zonedDateParts(new Date());
  const isToday = (value: string) => {
    const date = zonedDateParts(value);
    return date.year === today.year && date.month === today.month && date.day === today.day;
  };
  const todaySales = activeSales.filter((sale) => isToday(sale.createdAt));
  const omzet = todaySales.reduce((sum, sale) => sum + sale.total, 0);
  const grossProfit = todaySales.reduce((sum, sale) => sum + sale.items.reduce((itemSum, item) => {
    const product = products.find((p) => p.id === item.productId);
    return itemSum + (item.price - (item.costPrice ?? product?.purchasePrice ?? 0)) * item.qty;
  }, 0), 0);
  const lowStock = products.filter((p) => p.stock <= p.minimumStock);
  const stockValue = products.reduce((sum, p) => sum + p.stock * p.purchasePrice, 0);

  const hours = ["07", "09", "11", "13", "15", "17", "19"];
  const hourly = hours.map((hour) => {
    const start = Number(hour);
    return todaySales.filter((sale) => {
      const h = zonedDateParts(sale.createdAt).hour;
      return h >= start && h < start + 2;
    }).reduce((sum, sale) => sum + sale.total, 0);
  });
  const maxHour = Math.max(...hourly, 1);

  const productSales = new Map<string, number>();
  for (const sale of activeSales) {
    for (const item of sale.items) productSales.set(item.name, (productSales.get(item.name) ?? 0) + item.qty);
  }
  const topProducts = [...productSales.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxTop = Math.max(...topProducts.map(([, qty]) => qty), 1);

  return (
    <>
      <div className="page-head">
        <div><h1>Ringkasan toko</h1><p>Pantau penjualan, stok, dan performa operasional dari satu tempat.</p></div>
        <div className="actions"><Link href="/pos" className="btn btn-primary"><ShoppingBag size={17} /> Transaksi Baru</Link></div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 18 }}>
        <div className="card metric"><div className="metric-icon"><TrendingUp size={20} /></div><div className="metric-label">Omzet Hari Ini</div><div className="metric-value">{formatRupiah(omzet)}</div><div className="metric-foot">{todaySales.length} transaksi selesai</div></div>
        <div className="card metric"><div className="metric-icon"><ReceiptText size={20} /></div><div className="metric-label">Estimasi Laba Kotor</div><div className="metric-value">{formatRupiah(grossProfit)}</div><div className="metric-foot">Berdasarkan cost snapshot transaksi</div></div>
        <div className="card metric"><div className="metric-icon"><Boxes size={20} /></div><div className="metric-label">Nilai Persediaan</div><div className="metric-value">{formatRupiah(stockValue)}</div><div className="metric-foot">{products.reduce((s, p) => s + p.stock, 0)} unit tersedia</div></div>
        <div className="card metric"><div className="metric-icon" style={{ background: lowStock.length ? "var(--warning-soft)" : undefined, color: lowStock.length ? "var(--warning)" : undefined }}><AlertTriangle size={20} /></div><div className="metric-label">Stok Menipis</div><div className="metric-value">{lowStock.length} produk</div><div className="metric-foot">Perlu segera diperiksa / restock</div></div>
      </div>

      <div className="grid grid-2" style={{ marginBottom: 18 }}>
        <section className="card card-pad">
          <div className="section-title"><h2>Penjualan hari ini</h2><span>per 2 jam</span></div>
          <div className="bar-chart">
            {hourly.map((amount, index) => <div className="bar-col" key={hours[index]} title={formatRupiah(amount)}><div className="bar" style={{ height: `${Math.max(4, (amount / maxHour) * 175)}px` }} /><div className="bar-label">{hours[index]}.00</div></div>)}
          </div>
        </section>
        <section className="card card-pad">
          <div className="section-title"><h2>Produk paling laku</h2><span>transaksi tersimpan di server</span></div>
          {topProducts.length ? <div style={{ display: "grid", gap: 17 }}>
            {topProducts.map(([name, qty], index) => <div key={name}><div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 7, fontSize: 13 }}><span><strong>#{index + 1}</strong> &nbsp;{name}</span><strong>{qty} pcs</strong></div><div className="progress"><span style={{ width: `${(qty / maxTop) * 100}%` }} /></div></div>)}
          </div> : <div className="empty">Belum ada penjualan.</div>}
        </section>
      </div>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-pad" style={{ paddingBottom: 8 }}><div className="section-title"><h2>Transaksi terbaru</h2><Link href="/transactions" className="small muted">Lihat semua →</Link></div></div>
          <div className="table-wrap"><table><thead><tr><th>Invoice</th><th>Waktu</th><th>Total</th><th>Status</th></tr></thead><tbody>{sales.slice(0, 5).map((sale) => <tr key={sale.id}><td><strong>{sale.invoice}</strong></td><td>{formatDateTime(sale.createdAt)}</td><td>{formatRupiah(sale.total)}</td><td><span className={`badge ${sale.status === "COMPLETED" ? "badge-success" : "badge-danger"}`}>{sale.status === "COMPLETED" ? "Selesai" : "Batal"}</span></td></tr>)}</tbody></table></div>
        </section>
        <section className="card">
          <div className="card-pad" style={{ paddingBottom: 8 }}><div className="section-title"><h2>Perlu restock</h2><Link href="/inventory" className="small muted">Buka inventory →</Link></div></div>
          {lowStock.length ? <div className="table-wrap"><table><thead><tr><th>Produk</th><th>Stok</th><th>Minimum</th></tr></thead><tbody>{lowStock.slice(0, 6).map((p) => <tr key={p.id}><td><strong>{p.name}</strong><div className="small muted">{p.sku}</div></td><td><span className="badge badge-warning">{p.stock} {p.unit}</span></td><td>{p.minimumStock}</td></tr>)}</tbody></table></div> : <div className="empty"><Package size={28} /><div>Semua stok aman.</div></div>}
        </section>
      </div>
    </>
  );
}
