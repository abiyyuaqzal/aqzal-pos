"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Aqzal POS client error:", error);
  }, [error]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#f5f7fb" }}>
      <section style={{ width: "min(620px, 100%)", background: "white", border: "1px solid #e5e7eb", borderRadius: 18, padding: 24 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: "#b91c1c", marginBottom: 8 }}>APLIKASI MENGALAMI ERROR</div>
        <h1 style={{ margin: "0 0 10px", fontSize: 26 }}>Dashboard gagal dimuat dengan sempurna.</h1>
        <p style={{ color: "#667085", lineHeight: 1.6 }}>Klik coba lagi. Jika masih gagal, buka DevTools → Console dan kirim screenshot error merahnya agar penyebabnya bisa diketahui persis.</p>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: "#111827", color: "#e5e7eb", padding: 14, borderRadius: 12, fontSize: 12 }}>{error.message || "Unknown client error"}</pre>
        <button onClick={reset} style={{ marginTop: 14, border: 0, borderRadius: 10, background: "#111827", color: "white", padding: "10px 16px", fontWeight: 700, cursor: "pointer" }}>Coba lagi</button>
      </section>
    </main>
  );
}
