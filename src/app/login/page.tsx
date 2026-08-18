"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Boxes, Database, ShieldCheck, ShoppingCart } from "lucide-react";
import { useApp } from "@/context/app-context";

export default function LoginPage() {
  const router = useRouter();
  const { ready, user, login } = useApp();
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("Admin123!");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (ready && user) router.replace("/dashboard"); }, [ready, user, router]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    const result = await login(email, password); setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    router.replace("/dashboard");
  };
  return <div className="login-page">
    <section className="login-hero">
      <div className="brand" style={{ border: 0, padding: 0 }}><div className="brand-mark">A</div><div><div className="brand-title">Aqzal POS</div><div className="brand-sub">Inventory & Sales</div></div></div>
      <div><div className="badge badge-success">V3 • POSTGRESQL</div><h1>Kasir cepat. Stok rapi. Data tersimpan di server.</h1><p>V3 memakai PostgreSQL + Prisma di Ubuntu Server Anda. Transaksi, stok, produk, login dan audit tidak lagi bergantung pada localStorage browser.</p><div style={{ display:"flex",gap:22,marginTop:26,color:"rgba(255,255,255,.72)",flexWrap:"wrap" }}><span><ShoppingCart size={18}/> POS</span><span><Boxes size={18}/> Inventory</span><span><Database size={18}/> PostgreSQL</span><span><ShieldCheck size={18}/> RBAC</span></div></div>
      <div className="small" style={{ color:"rgba(255,255,255,.42)" }}>Session menggunakan cookie HttpOnly. Password disimpan sebagai bcrypt hash.</div>
    </section>
    <section className="login-panel"><form className="login-card" onSubmit={submit}><h2>Masuk ke Aqzal POS</h2><p>Akun diverifikasi langsung ke database server.</p><div className="form-group" style={{ marginBottom:14 }}><label>Email</label><input className="input" value={email} onChange={e=>setEmail(e.target.value)} type="email" required/></div><div className="form-group"><label>Password</label><input className="input" value={password} onChange={e=>setPassword(e.target.value)} type="password" required/></div>{error?<div className="error-box">{error}</div>:null}<button disabled={busy} className="btn btn-primary btn-full" style={{ marginTop:18 }} type="submit">{busy?"Memverifikasi…":"Masuk"} <ArrowRight size={17}/></button><div className="demo-credentials"><strong>Akun awal dari seed database</strong><br/>Admin: admin@example.com / Admin123!<br/>Kasir: kasir@example.com / Kasir123!<br/>Gudang: gudang@example.com / Gudang123!</div></form></section>
  </div>;
}
