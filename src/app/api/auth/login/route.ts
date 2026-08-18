import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { setSessionCookie } from "@/lib/auth";
import { apiError } from "@/lib/api";

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Email atau password tidak valid.", 400);

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email.trim().toLowerCase() },
    include: { userRoles: { include: { role: true } } },
  });
  if (!user || !user.isActive || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return apiError("Email atau password salah.", 401);
  }

  const roles = user.userRoles.map((row) => row.role.name);
  const role = roles.includes("ADMIN") ? "ADMIN" : roles.includes("KASIR") ? "KASIR" : roles.includes("STAFF_GUDANG") ? "STAFF_GUDANG" : null;
  if (!role) return apiError("User belum memiliki role aplikasi.", 403);
  await setSessionCookie(user.id);
  return NextResponse.json({ ok: true, user: { name: user.name, email: user.email, role } });
}
