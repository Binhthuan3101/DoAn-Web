const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { eq, sql } = require('drizzle-orm');
const { getDb, schema } = require('../config/db');

const { users } = schema;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const signToken = (user) =>
  jwt.sign(
    {
      userId: user.UserID,
      email: user.Email,
      fullName: user.FullName,
      role: user.Role || 'customer',
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

const formatUser = (user) => ({
  userId: user.UserID,
  fullName: user.FullName,
  email: user.Email,
  phone: user.Phone || '',
  address: user.Address || '',
  role: user.Role || 'customer',
});

const register = async (req, res) => {
  try {
    const fullName = String(req.body.fullName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const address = String(req.body.address || '').trim();
    const password = String(req.body.password || '');

    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Vui lòng nhập đầy đủ Họ tên, Email và Mật khẩu',
      });
    }

    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Địa chỉ email không hợp lệ',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Mật khẩu phải có ít nhất 6 ký tự',
      });
    }

    const db = await getDb();

    const existing = await db
      .select({ UserID: users.UserID })
      .from(users)
      .where(sql`LOWER(${users.Email}) = ${email}`);

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        data: null,
        message: 'Email này đã được sử dụng',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [user] = await db
      .insert(users)
      .output({
        UserID: users.UserID,
        FullName: users.FullName,
        Email: users.Email,
        Phone: users.Phone,
        Address: users.Address,
        Role: users.Role,
      })
      .values({
        FullName: fullName,
        Email: email,
        Phone: phone || null,
        Address: address || null,
        Password: hashedPassword,
      });

    const token = signToken(user);

    res.status(201).json({
      success: true,
      data: {
        token,
        user: formatUser(user),
      },
      message: 'Đăng ký tài khoản thành công!',
    });
  } catch (error) {
    console.error('Lỗi register:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi đăng ký',
    });
  }
};

const login = async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Vui lòng nhập Email và Mật khẩu',
      });
    }

    const db = await getDb();

    const [user] = await db
      .select({
        UserID: users.UserID,
        FullName: users.FullName,
        Email: users.Email,
        Password: users.Password,
        Phone: users.Phone,
        Address: users.Address,
        Role: users.Role,
      })
      .from(users)
      .where(sql`LOWER(${users.Email}) = ${email}`);

    if (!user) {
      return res.status(401).json({
        success: false,
        data: null,
        message: 'Email hoặc mật khẩu không đúng',
      });
    }

    const isMatch = user.Password && (await bcrypt.compare(password, user.Password));
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        data: null,
        message: 'Email hoặc mật khẩu không đúng',
      });
    }

    const token = signToken(user);

    res.json({
      success: true,
      data: {
        token,
        user: formatUser(user),
      },
      message: 'Đăng nhập thành công!',
    });
  } catch (error) {
    console.error('Lỗi login:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi đăng nhập',
    });
  }
};

const getMe = async (req, res) => {
  try {
    const db = await getDb();
    const [user] = await db
      .select({
        UserID: users.UserID,
        FullName: users.FullName,
        Email: users.Email,
        Phone: users.Phone,
        Address: users.Address,
        Role: users.Role,
      })
      .from(users)
      .where(eq(users.UserID, req.user.userId));

    if (!user) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Không tìm thấy người dùng',
      });
    }

    res.json({
      success: true,
      data: formatUser(user),
      message: 'Lấy thông tin thành công',
    });
  } catch (error) {
    console.error('Lỗi getMe:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server',
    });
  }
};

const updateMe = async (req, res) => {
  try {
    const fullName = String(req.body.fullName || '').trim();
    const phone = String(req.body.phone || '').trim();
    const address = String(req.body.address || '').trim();

    if (!fullName) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Họ tên không được để trống',
      });
    }

    const db = await getDb();
    const [updated] = await db
      .update(users)
      .set({
        FullName: fullName,
        Phone: phone || null,
        Address: address || null,
      })
      .output({
        inserted: {
          UserID: users.UserID,
          FullName: users.FullName,
          Email: users.Email,
          Phone: users.Phone,
          Address: users.Address,
          Role: users.Role,
        },
      })
      .where(eq(users.UserID, req.user.userId));

    if (!updated) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Không tìm thấy người dùng',
      });
    }

    res.json({
      success: true,
      data: formatUser(updated.inserted),
      message: 'Cập nhật thông tin cá nhân thành công',
    });
  } catch (error) {
    console.error('Lỗi updateMe:', error);
    res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi server khi cập nhật thông tin',
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
  updateMe,
};
