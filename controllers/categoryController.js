const { eq, asc, count, sql } = require('drizzle-orm');
const { getDb, schema } = require('../config/db');

const { categories, products } = schema;

const parsePositiveInt = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const getCategories = async (_req, res) => {
  try {
    const db = await getDb();
    const rows = await db
      .select({
        CategoryID: categories.CategoryID,
        CategoryName: categories.CategoryName,
        Description: categories.Description,
        CreatedAt: categories.CreatedAt,
        ProductCount: count(products.ProductID),
      })
      .from(categories)
      .leftJoin(products, eq(products.CategoryID, categories.CategoryID))
      .groupBy(
        categories.CategoryID,
        categories.CategoryName,
        categories.Description,
        categories.CreatedAt
      )
      .orderBy(asc(categories.CategoryName));

    res.json({
      success: true,
      data: rows.map((r) => ({ ...r, ProductCount: Number(r.ProductCount || 0) })),
      message: 'Lấy danh mục thành công',
    });
  } catch (error) {
    console.error('Lỗi getCategories:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi lấy danh mục',
    });
  }
};

const createCategory = async (req, res) => {
  try {
    const name = String(req.body.CategoryName || '').trim();
    const description = String(req.body.Description || '').trim();

    if (!name) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Tên danh mục không được để trống',
      });
    }

    const db = await getDb();
    const dup = await db
      .select({ CategoryID: categories.CategoryID })
      .from(categories)
      .where(sql`LOWER(${categories.CategoryName}) = LOWER(${name})`);

    if (dup.length > 0) {
      return res.status(409).json({
        success: false,
        data: null,
        message: 'Danh mục này đã tồn tại',
      });
    }

    const [created] = await db
      .insert(categories)
      .output()
      .values({
        CategoryName: name,
        Description: description || null,
      });

    res.status(201).json({
      success: true,
      data: created,
      message: 'Thêm danh mục thành công',
    });
  } catch (error) {
    console.error('Lỗi createCategory:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi thêm danh mục',
    });
  }
};

const updateCategory = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'ID danh mục không hợp lệ',
      });
    }

    const name = String(req.body.CategoryName || '').trim();
    const description = String(req.body.Description || '').trim();

    if (!name) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Tên danh mục không được để trống',
      });
    }

    const db = await getDb();
    const [updated] = await db
      .update(categories)
      .set({
        CategoryName: name,
        Description: description || null,
      })
      .output()
      .where(eq(categories.CategoryID, id));

    if (!updated) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Không tìm thấy danh mục',
      });
    }

    res.json({
      success: true,
      data: updated,
      message: 'Cập nhật danh mục thành công',
    });
  } catch (error) {
    console.error('Lỗi updateCategory:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi cập nhật danh mục',
    });
  }
};

const deleteCategory = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'ID danh mục không hợp lệ',
      });
    }

    const db = await getDb();
    const [{ cnt }] = await db
      .select({ cnt: count() })
      .from(products)
      .where(eq(products.CategoryID, id));

    if (Number(cnt) > 0) {
      return res.status(400).json({
        success: false,
        data: null,
        message: `Không thể xóa: danh mục đang có ${cnt} sản phẩm`,
      });
    }

    const deleted = await db
      .delete(categories)
      .output({ CategoryID: categories.CategoryID })
      .where(eq(categories.CategoryID, id));

    if (deleted.length === 0) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Không tìm thấy danh mục',
      });
    }

    res.json({
      success: true,
      data: null,
      message: 'Xóa danh mục thành công',
    });
  } catch (error) {
    console.error('Lỗi deleteCategory:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi xóa danh mục',
    });
  }
};

module.exports = { getCategories, createCategory, updateCategory, deleteCategory };
