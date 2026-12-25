const { eq, and, or, like, desc, sql } = require('drizzle-orm');
const { getDb, schema } = require('../config/db');

const { products, categories, orderDetails } = schema;

const parsePositiveInt = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const isSafeImageUrl = (url) => {
  if (!url) return true;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const normalizeProduct = (row) => ({
  ...row,
  Price: Number(row.Price),
});

const validateProductPayload = (body) => {
  const ProductName = String(body.ProductName || '').trim();
  const Description = String(body.Description || '').trim();
  const ImageURL = String(body.ImageURL || '').trim();
  const Price = Number(body.Price);
  const Stock = body.Stock === undefined || body.Stock === '' ? 0 : Number(body.Stock);
  const CategoryID = parsePositiveInt(body.CategoryID);

  if (!ProductName) {
    return { error: 'Vui lòng nhập tên sản phẩm' };
  }
  if (!Number.isFinite(Price) || Price < 0) {
    return { error: 'Giá sản phẩm phải là số không âm hợp lệ' };
  }
  if (!Number.isInteger(Stock) || Stock < 0) {
    return { error: 'Số lượng tồn kho phải là số nguyên không âm' };
  }
  if (!CategoryID) {
    return { error: 'Vui lòng chọn danh mục hợp lệ' };
  }
  if (!isSafeImageUrl(ImageURL)) {
    return { error: 'URL ảnh chỉ hỗ trợ định dạng http://, https:// hoặc đường dẫn nội bộ /' };
  }

  return {
    data: {
      ProductName,
      Description: Description || null,
      Price,
      Stock,
      ImageURL: ImageURL || null,
      CategoryID,
    },
  };
};

const getProducts = async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();
    const db = await getDb();

    const conditions = [];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          like(products.ProductName, pattern),
          like(products.Description, pattern),
          like(categories.CategoryName, pattern)
        )
      );
    }
    if (category) {
      conditions.push(eq(categories.CategoryName, category));
    }

    const baseQuery = db
      .select({
        ProductID: products.ProductID,
        ProductName: products.ProductName,
        Description: products.Description,
        Price: products.Price,
        Stock: products.Stock,
        ImageURL: products.ImageURL,
        CategoryID: products.CategoryID,
        CreatedAt: products.CreatedAt,
        UpdatedAt: products.UpdatedAt,
        CategoryName: categories.CategoryName,
      })
      .from(products)
      .innerJoin(categories, eq(products.CategoryID, categories.CategoryID));

    const rows = conditions.length
      ? await baseQuery.where(and(...conditions)).orderBy(desc(products.ProductID))
      : await baseQuery.orderBy(desc(products.ProductID));

    res.json({
      success: true,
      data: rows.map(normalizeProduct),
      message: 'Lấy danh sách sản phẩm thành công',
    });
  } catch (error) {
    console.error('Lỗi getProducts:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi lấy sản phẩm',
    });
  }
};

const getProductById = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'ID sản phẩm không hợp lệ',
      });
    }

    const db = await getDb();
    const [row] = await db
      .select({
        ProductID: products.ProductID,
        ProductName: products.ProductName,
        Description: products.Description,
        Price: products.Price,
        Stock: products.Stock,
        ImageURL: products.ImageURL,
        CategoryID: products.CategoryID,
        CreatedAt: products.CreatedAt,
        UpdatedAt: products.UpdatedAt,
        CategoryName: categories.CategoryName,
      })
      .from(products)
      .innerJoin(categories, eq(products.CategoryID, categories.CategoryID))
      .where(eq(products.ProductID, id));

    if (!row) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Không tìm thấy sản phẩm',
      });
    }

    res.json({
      success: true,
      data: normalizeProduct(row),
      message: 'Lấy chi tiết sản phẩm thành công',
    });
  } catch (error) {
    console.error('Lỗi getProductById:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi lấy chi tiết sản phẩm',
    });
  }
};

const createProduct = async (req, res) => {
  try {
    const validated = validateProductPayload(req.body);
    if (validated.error) {
      return res.status(400).json({ success: false, data: null, message: validated.error });
    }
    const { ProductName, Description, Price, Stock, ImageURL, CategoryID } = validated.data;

    const db = await getDb();
    const [cat] = await db
      .select({
        CategoryID: categories.CategoryID,
        CategoryName: categories.CategoryName,
      })
      .from(categories)
      .where(eq(categories.CategoryID, CategoryID));

    if (!cat) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Danh mục không tồn tại',
      });
    }

    const [created] = await db
      .insert(products)
      .output()
      .values({
        ProductName,
        Description,
        Price,
        Stock,
        ImageURL,
        CategoryID,
      });

    res.status(201).json({
      success: true,
      data: {
        ...normalizeProduct(created),
        CategoryName: cat.CategoryName,
      },
      message: 'Thêm sản phẩm thành công',
    });
  } catch (error) {
    console.error('Lỗi createProduct:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi thêm sản phẩm',
    });
  }
};

const updateProduct = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'ID sản phẩm không hợp lệ',
      });
    }

    const validated = validateProductPayload(req.body);
    if (validated.error) {
      return res.status(400).json({ success: false, data: null, message: validated.error });
    }
    const { ProductName, Description, Price, Stock, ImageURL, CategoryID } = validated.data;

    const db = await getDb();
    const [cat] = await db
      .select({
        CategoryID: categories.CategoryID,
        CategoryName: categories.CategoryName,
      })
      .from(categories)
      .where(eq(categories.CategoryID, CategoryID));

    if (!cat) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Danh mục không tồn tại',
      });
    }

    const [updated] = await db
      .update(products)
      .set({
        ProductName,
        Description,
        Price,
        Stock,
        ImageURL,
        CategoryID,
        UpdatedAt: sql`GETDATE()`,
      })
      .output()
      .where(eq(products.ProductID, id));

    if (!updated) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Không tìm thấy sản phẩm',
      });
    }

    res.json({
      success: true,
      data: {
        ...normalizeProduct(updated),
        CategoryName: cat.CategoryName,
      },
      message: 'Cập nhật sản phẩm thành công',
    });
  } catch (error) {
    console.error('Lỗi updateProduct:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi cập nhật sản phẩm',
    });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'ID sản phẩm không hợp lệ',
      });
    }

    const db = await getDb();
    const inOrders = await db
      .select({ OrderDetailID: orderDetails.OrderDetailID })
      .top(1)
      .from(orderDetails)
      .where(eq(orderDetails.ProductID, id));

    if (inOrders.length > 0) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Không thể xóa: sản phẩm đã có trong đơn hàng. Hãy đặt Tồn kho = 0 thay vì xóa.',
      });
    }

    const deleted = await db
      .delete(products)
      .output({ ProductID: products.ProductID })
      .where(eq(products.ProductID, id));

    if (deleted.length === 0) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Không tìm thấy sản phẩm',
      });
    }

    res.json({
      success: true,
      data: null,
      message: 'Xóa sản phẩm thành công',
    });
  } catch (error) {
    console.error('Lỗi deleteProduct:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi xóa sản phẩm',
    });
  }
};

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
