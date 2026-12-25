const jwt = require("jsonwebtoken");

const extractToken = (req) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  return authHeader.slice(7).trim() || null;
};

const authenticateToken = (req, res, next) => {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      data: null,
      message: "Bạn cần đăng nhập để thực hiện thao tác này",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { userId, email, fullName, role }
    next();
  } catch {
    return res.status(401).json({
      success: false,
      data: null,
      message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn",
    });
  }
};

const optionalAuth = (req, _res, next) => {
  const token = extractToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      req.user = null;
    }
  }
  next();
};

const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      data: null,
      message: "Bạn cần đăng nhập để thực hiện thao tác này",
    });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({
      success: false,
      data: null,
      message: "Bạn không có quyền truy cập chức năng quản trị",
    });
  }
  next();
};

module.exports = { authenticateToken, optionalAuth, requireAdmin };
