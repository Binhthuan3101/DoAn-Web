const { eq, and, or, like, gte, desc, inArray, sql } = require('drizzle-orm');
const { getDb, schema } = require('../config/db');

const { orders, orderDetails, products, users } = schema;
const ALLOWED_STATUSES = ['Pending', 'Confirmed', 'Shipping', 'Completed', 'Cancelled'];

const parsePositiveInt = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const createOrder = async (req, res) => {
  const customerName = String(req.body.customerName || '').trim();
  const customerPhone = String(req.body.customerPhone || '').trim();
  const customerAddress = String(req.body.customerAddress || '').trim();
  const rawItems = req.body.items;
  const userId = req.user ? req.user.userId : null;

  if (!customerName || !customerPhone || !customerAddress) {
    return res.status(400).json({
      success: false,
      data: null,
      message: 'Vui lòng nhập đầy đủ họ tên, số điện thoại và địa chỉ giao hàng',
    });
  }

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return res.status(400).json({
      success: false,
      data: null,
      message: 'Giỏ hàng đang trống',
    });
  }

  // Merge duplicate productIds and validate positive integer quantities
  const itemMap = new Map();
  for (const item of rawItems) {
    const productId = parsePositiveInt(item?.productId);
    const quantity = parsePositiveInt(item?.quantity);
    if (!productId || !quantity) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Số lượng hoặc mã sản phẩm trong đơn hàng không hợp lệ',
      });
    }
    itemMap.set(productId, (itemMap.get(productId) || 0) + quantity);
  }

  const normalizedItems = Array.from(itemMap.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));

  try {
    const db = await getDb();

    const created = await db.transaction(async (tx) => {
      let totalAmount = 0;
      const verifiedItems = [];

      for (const item of normalizedItems) {
        const [product] = await tx
          .select({
            ProductID: products.ProductID,
            ProductName: products.ProductName,
            Price: products.Price,
            Stock: products.Stock,
          })
          .from(products)
          .where(eq(products.ProductID, item.productId));

        if (!product) {
          throw new Error(`Sản phẩm mã #${item.productId} không tồn tại`);
        }
        if (product.Stock < item.quantity) {
          throw new Error(
            `Sản phẩm "${product.ProductName}" không đủ tồn kho (chỉ còn ${product.Stock})`
          );
        }

        const unitPrice = Number(product.Price);
        totalAmount += unitPrice * item.quantity;
        verifiedItems.push({
          productId: product.ProductID,
          productName: product.ProductName,
          quantity: item.quantity,
          unitPrice,
        });
      }

      const [createdOrder] = await tx
        .insert(orders)
        .output({
          OrderID: orders.OrderID,
          Status: orders.Status,
          OrderDate: orders.OrderDate,
        })
        .values({
          UserID: userId,
          CustomerName: customerName,
          CustomerPhone: customerPhone,
          CustomerAddress: customerAddress,
          TotalAmount: totalAmount,
          Status: 'Pending',
        });

      await tx.insert(orderDetails).values(
        verifiedItems.map((item) => ({
          OrderID: createdOrder.OrderID,
          ProductID: item.productId,
          Quantity: item.quantity,
          UnitPrice: item.unitPrice,
        }))
      );

      for (const item of verifiedItems) {
        const updated = await tx
          .update(products)
          .set({
            Stock: sql`${products.Stock} - ${item.quantity}`,
            UpdatedAt: sql`GETDATE()`,
          })
          .output({ inserted: { ProductID: products.ProductID } })
          .where(
            and(
              eq(products.ProductID, item.productId),
              gte(products.Stock, item.quantity)
            )
          );

        if (updated.length === 0) {
          throw new Error(
            `Sản phẩm "${item.productName}" không đủ tồn kho, vui lòng thử lại`
          );
        }
      }

      return {
        orderId: createdOrder.OrderID,
        totalAmount,
        status: createdOrder.Status,
        orderDate: createdOrder.OrderDate,
      };
    });

    res.status(201).json({
      success: true,
      data: created,
      message: `Đặt hàng #${created.orderId} thành công!`,
    });
  } catch (error) {
    console.error('Lỗi createOrder:', error);
    res.status(400).json({
      success: false,
      data: null,
      message: error.message || 'Không thể tạo đơn hàng',
    });
  }
};

const getMyOrders = async (req, res) => {
  try {
    const db = await getDb();
    const orderRows = await db
      .select({
        OrderID: orders.OrderID,
        CustomerName: orders.CustomerName,
        CustomerPhone: orders.CustomerPhone,
        CustomerAddress: orders.CustomerAddress,
        TotalAmount: orders.TotalAmount,
        Status: orders.Status,
        OrderDate: orders.OrderDate,
      })
      .from(orders)
      .where(eq(orders.UserID, req.user.userId))
      .orderBy(desc(orders.OrderDate), desc(orders.OrderID));

    const orderIds = orderRows.map((o) => o.OrderID);
    const detailRows = orderIds.length
      ? await db
          .select({
            OrderID: orderDetails.OrderID,
            ProductID: orderDetails.ProductID,
            ProductName: products.ProductName,
            ImageURL: products.ImageURL,
            Quantity: orderDetails.Quantity,
            UnitPrice: orderDetails.UnitPrice,
          })
          .from(orderDetails)
          .innerJoin(products, eq(products.ProductID, orderDetails.ProductID))
          .where(inArray(orderDetails.OrderID, orderIds))
      : [];

    const data = orderRows.map((o) => ({
      ...o,
      TotalAmount: Number(o.TotalAmount),
      items: detailRows
        .filter((d) => d.OrderID === o.OrderID)
        .map((d) => ({ ...d, UnitPrice: Number(d.UnitPrice) })),
    }));

    res.json({
      success: true,
      data,
      message: 'Lấy đơn hàng thành công',
    });
  } catch (error) {
    console.error('Lỗi getMyOrders:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi lấy danh sách đơn hàng',
    });
  }
};

const getAllOrders = async (req, res) => {
  try {
    const status = String(req.query.status || '').trim();
    const search = String(req.query.search || '').trim();
    const db = await getDb();

    const conditions = [];
    if (status && ALLOWED_STATUSES.includes(status)) {
      conditions.push(eq(orders.Status, status));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          like(orders.CustomerName, pattern),
          like(orders.CustomerPhone, pattern),
          like(sql`CAST(${orders.OrderID} AS NVARCHAR)`, pattern)
        )
      );
    }

    const baseQuery = db
      .select({
        OrderID: orders.OrderID,
        UserID: orders.UserID,
        CustomerName: orders.CustomerName,
        CustomerPhone: orders.CustomerPhone,
        CustomerAddress: orders.CustomerAddress,
        TotalAmount: orders.TotalAmount,
        Status: orders.Status,
        OrderDate: orders.OrderDate,
        UserEmail: users.Email,
      })
      .from(orders)
      .leftJoin(users, eq(users.UserID, orders.UserID));

    const orderRows = conditions.length
      ? await baseQuery.where(and(...conditions)).orderBy(desc(orders.OrderDate), desc(orders.OrderID))
      : await baseQuery.orderBy(desc(orders.OrderDate), desc(orders.OrderID));

    const orderIds = orderRows.map((o) => o.OrderID);
    const detailRows = orderIds.length
      ? await db
          .select({
            OrderID: orderDetails.OrderID,
            ProductID: orderDetails.ProductID,
            ProductName: products.ProductName,
            ImageURL: products.ImageURL,
            Quantity: orderDetails.Quantity,
            UnitPrice: orderDetails.UnitPrice,
          })
          .from(orderDetails)
          .innerJoin(products, eq(products.ProductID, orderDetails.ProductID))
          .where(inArray(orderDetails.OrderID, orderIds))
      : [];

    const data = orderRows.map((o) => ({
      ...o,
      TotalAmount: Number(o.TotalAmount),
      items: detailRows
        .filter((d) => d.OrderID === o.OrderID)
        .map((d) => ({ ...d, UnitPrice: Number(d.UnitPrice) })),
    }));

    res.json({
      success: true,
      data,
      message: 'Lấy tất cả đơn hàng thành công',
    });
  } catch (error) {
    console.error('Lỗi getAllOrders:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi lấy danh sách đơn hàng',
    });
  }
};

const updateOrderStatus = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const nextStatus = String(req.body.status || '').trim();

  if (!id) {
    return res.status(400).json({
      success: false,
      data: null,
      message: 'ID đơn hàng không hợp lệ',
    });
  }
  if (!ALLOWED_STATUSES.includes(nextStatus)) {
    return res.status(400).json({
      success: false,
      data: null,
      message: 'Trạng thái đơn hàng không hợp lệ',
    });
  }

  try {
    const db = await getDb();

    const updated = await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ OrderID: orders.OrderID, Status: orders.Status })
        .from(orders)
        .where(eq(orders.OrderID, id));

      if (!current) {
        return null;
      }

      const prevStatus = current.Status;

      if (prevStatus !== 'Cancelled' && nextStatus === 'Cancelled') {
        const items = await tx
          .select({
            ProductID: orderDetails.ProductID,
            Quantity: orderDetails.Quantity,
          })
          .from(orderDetails)
          .where(eq(orderDetails.OrderID, id));

        for (const item of items) {
          await tx
            .update(products)
            .set({
              Stock: sql`${products.Stock} + ${item.Quantity}`,
              UpdatedAt: sql`GETDATE()`,
            })
            .where(eq(products.ProductID, item.ProductID));
        }
      } else if (prevStatus === 'Cancelled' && nextStatus !== 'Cancelled') {
        const items = await tx
          .select({
            ProductID: orderDetails.ProductID,
            Quantity: orderDetails.Quantity,
          })
          .from(orderDetails)
          .where(eq(orderDetails.OrderID, id));

        for (const item of items) {
          const restock = await tx
            .update(products)
            .set({
              Stock: sql`${products.Stock} - ${item.Quantity}`,
              UpdatedAt: sql`GETDATE()`,
            })
            .output({ inserted: { ProductID: products.ProductID } })
            .where(
              and(
                eq(products.ProductID, item.ProductID),
                gte(products.Stock, item.Quantity)
              )
            );

          if (restock.length === 0) {
            throw new Error('Không đủ tồn kho để khôi phục đơn hàng đã hủy');
          }
        }
      }

      const [orderRow] = await tx
        .update(orders)
        .set({ Status: nextStatus })
        .output()
        .where(eq(orders.OrderID, id));

      return orderRow;
    });

    if (!updated) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Không tìm thấy đơn hàng',
      });
    }

    res.json({
      success: true,
      data: { ...updated, TotalAmount: Number(updated.TotalAmount) },
      message: `Đã cập nhật trạng thái đơn #${id}`,
    });
  } catch (error) {
    console.error('Lỗi updateOrderStatus:', error);
    res.status(400).json({
      success: false,
      data: null,
      message: error.message || 'Lỗi cập nhật trạng thái đơn hàng',
    });
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  getAllOrders,
  updateOrderStatus,
  ALLOWED_STATUSES,
};
