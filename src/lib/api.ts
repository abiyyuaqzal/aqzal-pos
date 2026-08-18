import { NextResponse } from "next/server";

export function apiError(message: string, status = 400) {
  return NextResponse.json({ ok: false, message }, { status });
}

export function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan pada server.";
}
