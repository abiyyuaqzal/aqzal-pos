import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  // --- Roles -----------------------------------------------------------
  const [adminRole, kasirRole, gudangRole] = await Promise.all([
    prisma.role.upsert({
      where: { name: "ADMIN" },
      update: {},
      create: { name: "ADMIN", description: "Full access to all modules" },
    }),
    prisma.role.upsert({
      where: { name: "KASIR" },
      update: {},
      create: { name: "KASIR", description: "Point of sale transactions only" },
    }),
    prisma.role.upsert({
      where: { name: "STAFF_GUDANG" },
      update: {},
      create: { name: "STAFF_GUDANG", description: "Inventory & warehouse operations" },
    }),
  ]);

  // --- Admin user --------------------------------------------------------
  const adminPasswordHash = await bcrypt.hash("Admin123!", 12);
  const admin = await prisma.user.upsert({
    where: { email: "admin@example.com" },
    update: {},
    create: {
      email: "admin@example.com",
      name: "Administrator",
      passwordHash: adminPasswordHash,
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
    update: {},
    create: { userId: admin.id, roleId: adminRole.id },
  });

  // A sample cashier + warehouse staff user for testing RBAC.
  const kasirUser = await prisma.user.upsert({
    where: { email: "kasir@example.com" },
    update: {},
    create: {
      email: "kasir@example.com",
      name: "Budi (Kasir)",
      passwordHash: await bcrypt.hash("Kasir123!", 12),
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: kasirUser.id, roleId: kasirRole.id } },
    update: {},
    create: { userId: kasirUser.id, roleId: kasirRole.id },
  });

  const gudangUser = await prisma.user.upsert({
    where: { email: "gudang@example.com" },
    update: {},
    create: {
      email: "gudang@example.com",
      name: "Andi (Staff Gudang)",
      passwordHash: await bcrypt.hash("Gudang123!", 12),
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: gudangUser.id, roleId: gudangRole.id } },
    update: {},
    create: { userId: gudangUser.id, roleId: gudangRole.id },
  });

  // --- Unit ----------------------------------------------------------
  const pcsUnit = await prisma.unit.upsert({
    where: { symbol: "PCS" },
    update: {},
    create: { name: "Pieces", symbol: "PCS" },
  });

  // --- Categories ------------------------------------------------------
  const categoryNames = ["Minuman", "Makanan", "Snack", "Elektronik", "ATK", "Peralatan Rumah"];
  const categories = new Map<string, string>();
  for (const name of categoryNames) {
    const cat = await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    categories.set(name, cat.id);
  }

  // --- Warehouses --------------------------------------------------------
  const gudangUtama = await prisma.warehouse.upsert({
    where: { name: "Gudang Utama" },
    update: {},
    create: { name: "Gudang Utama", address: "Jl. Industri No. 1", isDefault: true },
  });
  const gudangToko = await prisma.warehouse.upsert({
    where: { name: "Gudang Toko" },
    update: {},
    create: { name: "Gudang Toko", address: "Jl. Toko No. 1" },
  });

  // --- Store settings (singleton) -----------------------------------------
  await prisma.storeSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      storeName: "Aqzal POS",
      currency: "IDR",
      timezone: "Asia/Jayapura",
      allowNegativeStock: false,
      defaultWarehouseId: gudangUtama.id,
    },
  });

  // --- Customers & suppliers ------------------------------------------
  await prisma.customer.upsert({
    where: { id: "walkin-customer" },
    update: {},
    create: { id: "walkin-customer", name: "Walk-in Customer" },
  });

  await prisma.supplier.upsert({
    where: { id: "default-supplier" },
    update: {},
    create: {
      id: "default-supplier",
      name: "PT Distribusi Sejahtera",
      contactPerson: "Sales Rep",
      phone: "021-1234567",
    },
  });

  // --- Products ----------------------------------------------------------
  const products = [
    { sku: "DRK-001", barcode: "8991234567890", name: "Coca-Cola 330ml", category: "Minuman", buy: 5000, sell: 7000, min: 20 },
    { sku: "DRK-002", barcode: "8991234567891", name: "Aqua 600ml", category: "Minuman", buy: 2500, sell: 4000, min: 30 },
    { sku: "FOOD-001", barcode: "8991234567892", name: "Indomie Goreng", category: "Makanan", buy: 2800, sell: 3500, min: 50 },
    { sku: "DRK-003", barcode: "8991234567893", name: "Kopi ABC", category: "Minuman", buy: 1500, sell: 2500, min: 25 },
    { sku: "DRK-004", barcode: "8991234567894", name: "Teh Botol", category: "Minuman", buy: 3500, sell: 5000, min: 20 },
  ];

  for (const p of products) {
    const product = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: {
        sku: p.sku,
        barcode: p.barcode,
        name: p.name,
        categoryId: categories.get(p.category)!,
        unitId: pcsUnit.id,
        purchasePrice: p.buy,
        sellingPrice: p.sell,
        minimumStock: p.min,
      },
    });

    // Give each product an opening balance in Gudang Utama via a real
    // PURCHASE stock movement, so the ledger and the cached balance
    // agree from day one (never write Inventory without a movement).
    const openingQty = p.min * 5;
    const existing = await prisma.inventory.findUnique({
      where: { productId_warehouseId: { productId: product.id, warehouseId: gudangUtama.id } },
    });
    if (!existing) {
      await prisma.$transaction([
        prisma.inventory.create({
          data: { productId: product.id, warehouseId: gudangUtama.id, quantity: openingQty },
        }),
        prisma.stockMovement.create({
          data: {
            productId: product.id,
            warehouseId: gudangUtama.id,
            type: "PURCHASE",
            quantityChange: openingQty,
            stockBefore: 0,
            stockAfter: openingQty,
            referenceType: "GOODS_RECEIPT",
            referenceId: "SEED",
            referenceNumber: "SEED-OPENING-BALANCE",
            note: "Opening balance (seed data)",
            userId: admin.id,
          },
        }),
      ]);
    }
  }

  console.log("Seed complete.");
  console.log("Login: admin@example.com / Admin123!");
  console.log("Login: kasir@example.com / Kasir123!");
  console.log("Login: gudang@example.com / Gudang123!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
