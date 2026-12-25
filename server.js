const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

const productRoutes = require("./routes/productRoutes");
const orderRoutes = require("./routes/orderRoutes");
const authRoutes = require("./routes/authRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const adminRoutes = require("./routes/adminRoutes");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

// API Routes
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/admin", adminRoutes);

// 404 JSON for unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    data: null,
    message: `Không tìm thấy API endpoint: ${req.method} ${req.originalUrl}`,
  });
});

// SPA Fallback for client pages
app.use((_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Global error handler (e.g. invalid JSON payload)
app.use((err, _req, res, _next) => {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      data: null,
      message: "Dữ liệu JSON gửi lên không hợp lệ",
    });
  }
  console.error("Unhandled server error:", err);
  res.status(500).json({
    success: false,
    data: null,
    message: "Lỗi hệ thống, vui lòng thử lại sau",
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Server đang chạy tại http://localhost:${PORT}`);
});
