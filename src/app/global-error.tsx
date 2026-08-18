"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="id">
      <body style={{ margin: 0, fontFamily: "Arial, sans-serif", background: "#f5f7fb" }}>
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
          <section style={{ width: "min(620px, 100%)", background: "white", border: "1px solid #e5e7eb", borderRadius: 18, padding: 24 }}>
            <h1 style={{ marginTop: 0 }}>Aqzal POS gagal dimuat.</h1>
            <p>{error.message || "Terjadi error pada aplikasi."}</p>
            <button onClick={reset} style={{ border: 0, borderRadius: 10, background: "#111827", color: "white", padding: "10px 16px", fontWeight: 700 }}>Coba lagi</button>
          </section>
        </main>
      </body>
    </html>
  );
}
