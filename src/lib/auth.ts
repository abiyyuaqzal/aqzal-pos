import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

const COOKIE_NAME = "aqzal_pos_session";
const SESSION_HOURS = 12;

type RoleName = "ADMIN" | "KASIR" | "STAFF_GUDANG";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: RoleName;
};

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 24) {
    throw new Error("AUTH_SECRET belum di-set atau terlalu pendek (minimum 24 karakter).");
  }
  return value;
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function makeToken(userId: string) {
  const expires = Date.now() + SESSION_HOURS * 60 * 60 * 1000;
  const payload = `${userId}.${expires}`;
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token: string): { userId: string; expires: number } | null {
  const [userId, expiresRaw, signature] = token.split(".");
  if (!userId || !expiresRaw || !signature) return null;
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires <= Date.now()) return null;
  const expected = sign(`${userId}.${expiresRaw}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { userId, expires };
}

export async function setSessionCookie(userId: string) {
  const store = await cookies();
  store.set(COOKIE_NAME, makeToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: SESSION_HOURS * 60 * 60,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.set(COOKIE_NAME, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const parsed = verifyToken(token);
  if (!parsed) return null;

  const user = await prisma.user.findFirst({
    where: { id: parsed.userId, isActive: true },
    include: { userRoles: { include: { role: true } } },
  });
  if (!user) return null;

  const roles = user.userRoles.map((row) => row.role.name as RoleName);
  const role: RoleName | undefined = roles.includes("ADMIN") ? "ADMIN" : roles.includes("KASIR") ? "KASIR" : roles.includes("STAFF_GUDANG") ? "STAFF_GUDANG" : undefined;
  if (!role) return null;
  return { id: user.id, name: user.name, email: user.email, role };
}

export async function requireUser(allowed?: RoleName[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, status: 401, message: "Sesi login tidak valid atau sudah berakhir." };
  if (allowed && !allowed.includes(user.role)) return { ok: false as const, status: 403, message: "Akun Anda tidak memiliki izin untuk aksi ini." };
  return { ok: true as const, user };
}
