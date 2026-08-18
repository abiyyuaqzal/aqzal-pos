"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Boxes, Database, LayoutDashboard, LogOut, Menu, Package, ReceiptText, RefreshCw, ShoppingCart, X } from "lucide-react";
import { useApp } from "@/context/app-context";
import type { UserSession } from "@/lib/types";

const navItems: Array<{ href: string; label: string; icon: any; roles: UserSession["role"][] }> = [
  { href:"/dashboard",label:"Dashboard",icon:LayoutDashboard,roles:["ADMIN","KASIR","STAFF_GUDANG"] },
  { href:"/pos",label:"Kasir / POS",icon:ShoppingCart,roles:["ADMIN","KASIR"] },
  { href:"/products",label:"Produk",icon:Package,roles:["ADMIN","STAFF_GUDANG"] },
  { href:"/inventory",label:"Inventory",icon:Boxes,roles:["ADMIN","STAFF_GUDANG"] },
  { href:"/transactions",label:"Transaksi",icon:ReceiptText,roles:["ADMIN","KASIR"] },
  { href:"/reports",label:"Laporan",icon:BarChart3,roles:["ADMIN"] },
];
const pageTitles:Record<string,string>={"/dashboard":"Dashboard","/pos":"Kasir / Point of Sale","/products":"Master Produk","/inventory":"Inventory","/transactions":"Riwayat Transaksi","/reports":"Laporan"};
export function AppShell({children}:{children:React.ReactNode}){
  const pathname=usePathname(), router=useRouter();
  const {ready,loading,error,user,logout,refreshData,storeName,warehouseName}=useApp();
  const [open,setOpen]=useState(false);
  useEffect(()=>{ if(ready&&!user) router.replace("/login"); },[ready,user,router]);
  if(!ready) return <div style={{minHeight:"100vh",display:"grid",placeItems:"center"}}><div>Memeriksa sesi server…</div></div>;
  if(!user) return <div style={{minHeight:"100vh",display:"grid",placeItems:"center"}}><div>Mengarahkan ke login…</div></div>;
  const visible=navItems.filter(x=>x.roles.includes(user.role));
  return <div className="app-shell"><aside className={`sidebar ${open?"open":""}`}><div className="brand"><div className="brand-mark">A</div><div><div className="brand-title">{storeName}</div><div className="brand-sub">Inventory & Sales</div></div><button className="btn btn-secondary btn-sm mobile-menu" style={{marginLeft:"auto"}} onClick={()=>setOpen(false)}><X size={16}/></button></div><nav className="nav">{visible.map(item=>{const Icon=item.icon;return <Link key={item.href} href={item.href} className={`nav-link ${pathname===item.href?"active":""}`} onClick={()=>setOpen(false)}><Icon size={18}/>{item.label}</Link>})}</nav><div className="sidebar-bottom"><div className="user-chip"><div className="avatar">{user.name[0]?.toUpperCase()}</div><div><div style={{fontSize:13,fontWeight:800}}>{user.name}</div><div className="small">{user.role.replaceAll("_"," ")}</div></div></div><button className="btn btn-secondary btn-full btn-sm" onClick={async()=>{await logout();router.replace("/login")}}><LogOut size={15}/> Keluar</button></div></aside><main className="main"><header className="topbar"><div style={{display:"flex",alignItems:"center",gap:12}}><button className="btn btn-secondary btn-sm mobile-menu" onClick={()=>setOpen(true)}><Menu size={17}/></button><div><div className="topbar-title">{pageTitles[pathname]??"Aqzal POS"}</div><div className="topbar-meta"><Database size={12} style={{verticalAlign:-2}}/> PostgreSQL • {warehouseName}</div></div></div><button className="btn btn-secondary btn-sm" disabled={loading} onClick={()=>void refreshData()}><RefreshCw size={14}/>{loading?" Sinkron…":" Refresh"}</button></header>{error?<div style={{padding:"12px 24px 0"}}><div className="error-box">Backend: {error}</div></div>:null}<div className="content">{children}</div></main></div>;
}
