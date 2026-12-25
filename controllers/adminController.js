const { eq, ne, lte, asc, desc, count, sql } = require('drizzle-orm');
const { getDb, schema } = require('../config/db');

const { products, categories, users, orders } = schema;

const getDashboardStats = async (_req, res) => {
  try {
    const db = await getDb();

    const [
      [prodCount],
      [catCount],
      [userCount],
      [orderCount],
      [revenueRow],
      [lowCount],
      statusRows,
      lowStockRows,
      recentOrderRows,
    ] = await Promise.all([
      db.select({ value: count() }).from(products),
      db.select({ value: count() }).from(categories),
      db.select({ value: count() }).from(users),
      db.select({ value: count() }).from(orders),
      db
        .select({
          value: sql`ISNULL(SUM(${orders.TotalAmount}), 0)`,
        })
        .from(orders)
        .where(ne(orders.Status, 'Cancelled')),
      db
        .select({ value: count() })
        .from(products)
        .where(lte(products.Stock, 5)),
      db
        .select({
          Status: orders.Status,
          count: count(),
          amount: sql`ISNULL(SUM(${orders.TotalAmount}), 0)`,
        })
        .from(orders)
        .groupBy(orders.Status),
      db
        .select({
          ProductID: products.ProductID,
          ProductName: products.ProductName,
          Stock: products.Stock,
          Price: products.Price,
          ImageURL: products.ImageURL,
          CategoryName: categories.CategoryName,
        })
        .top(6)
        .from(products)
        .innerJoin(categories, eq(categories.CategoryID, products.CategoryID))
        .orderBy(asc(products.Stock), desc(products.ProductID)),
      db
        .select({
          OrderID: orders.OrderID,
          CustomerName: orders.CustomerName,
          CustomerPhone: orders.CustomerPhone,
          TotalAmount: orders.TotalAmount,
          Status: orders.Status,
          OrderDate: orders.OrderDate,
        })
        .top(6)
        .from(orders)
        .orderBy(desc(orders.OrderDate), desc(orders.OrderID)),
    ]);

    res.json({
      success: true,
      data: {
        summary: {
          totalProducts: Number(prodCount.value || 0),
          totalCategories: Number(catCount.value || 0),
          totalUsers: Number(userCount.value || 0),
          totalOrders: Number(orderCount.value || 0),
          totalRevenue: Number(revenueRow.value || 0),
          lowStockCount: Number(lowCount.value || 0),
        },
        ordersByStatus: statusRows.map((r) => ({
          Status: r.Status,
          count: Number(r.count || 0),
          amount: Number(r.amount || 0),
        })),
        lowStockProducts: lowStockRows.map((p) => ({
          ...p,
          Price: Number(p.Price),
        })),
        recentOrders: recentOrderRows.map((o) => ({
          ...o,
          TotalAmount: Number(o.TotalAmount),
        })),
      },
      message: 'Lấy thống kê thành công',
    });
  } catch (error) {
    console.error('Lỗi getDashboardStats:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi lấy thống kê quản trị',
    });
  }
};

module.exports = { getDashboardStats };
