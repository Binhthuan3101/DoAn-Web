const {
  mssqlTable,
  int,
  nvarchar,
  decimal,
  datetime2,
} = require('drizzle-orm/mssql-core');

const categories = mssqlTable('Categories', {
  CategoryID: int('CategoryID').primaryKey().identity(),
  CategoryName: nvarchar('CategoryName', { length: 100 }).notNull(),
  Description: nvarchar('Description', { length: 500 }),
  CreatedAt: datetime2('CreatedAt'),
});

const products = mssqlTable('Products', {
  ProductID: int('ProductID').primaryKey().identity(),
  ProductName: nvarchar('ProductName', { length: 200 }).notNull(),
  Description: nvarchar('Description', { length: 'max' }),
  Price: decimal('Price', { precision: 18, scale: 2, mode: 'number' }).notNull(),
  Stock: int('Stock').notNull().default(0),
  ImageURL: nvarchar('ImageURL', { length: 500 }),
  CategoryID: int('CategoryID')
    .notNull()
    .references(() => categories.CategoryID),
  CreatedAt: datetime2('CreatedAt'),
  UpdatedAt: datetime2('UpdatedAt'),
});

const users = mssqlTable('Users', {
  UserID: int('UserID').primaryKey().identity(),
  FullName: nvarchar('FullName', { length: 100 }).notNull(),
  Email: nvarchar('Email', { length: 150 }).notNull(),
  Phone: nvarchar('Phone', { length: 20 }),
  Address: nvarchar('Address', { length: 300 }),
  Password: nvarchar('Password', { length: 255 }),
  Role: nvarchar('Role', { length: 20 }).notNull().default('customer'),
  CreatedAt: datetime2('CreatedAt'),
});

const orders = mssqlTable('Orders', {
  OrderID: int('OrderID').primaryKey().identity(),
  UserID: int('UserID').references(() => users.UserID),
  CustomerName: nvarchar('CustomerName', { length: 100 }).notNull(),
  CustomerPhone: nvarchar('CustomerPhone', { length: 20 }).notNull(),
  CustomerAddress: nvarchar('CustomerAddress', { length: 300 }).notNull(),
  TotalAmount: decimal('TotalAmount', { precision: 18, scale: 2, mode: 'number' }).notNull(),
  Status: nvarchar('Status', { length: 50 }).notNull().default('Pending'),
  OrderDate: datetime2('OrderDate'),
});

const orderDetails = mssqlTable('OrderDetails', {
  OrderDetailID: int('OrderDetailID').primaryKey().identity(),
  OrderID: int('OrderID')
    .notNull()
    .references(() => orders.OrderID),
  ProductID: int('ProductID')
    .notNull()
    .references(() => products.ProductID),
  Quantity: int('Quantity').notNull(),
  UnitPrice: decimal('UnitPrice', { precision: 18, scale: 2, mode: 'number' }).notNull(),
});

module.exports = {
  categories,
  products,
  users,
  orders,
  orderDetails,
};
