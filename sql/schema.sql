-- BismarShop Admin - MySQL schema (InnoDB, utf8mb4)
-- Import order matters due to FKs

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS=0;

-- Admin users (optional; demo can remain in-memory)
CREATE TABLE IF NOT EXISTS admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL,
  role ENUM('super_admin','manager','staff') NOT NULL DEFAULT 'manager',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Products
CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(100) NOT NULL,
  regular_price BIGINT NOT NULL,
  promo_price BIGINT NULL,
  stock INT NOT NULL DEFAULT 0,
  status ENUM('active','inactive','low_stock') NOT NULL DEFAULT 'active',
  description TEXT NULL,
  sold_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Product images (1..n)
CREATE TABLE IF NOT EXISTS product_images (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  image_url VARCHAR(500) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_product_images_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Customers
CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NULL,
  phone VARCHAR(50) NULL,
  address VARCHAR(255) NULL,
  status ENUM('active','inactive','banned') NOT NULL DEFAULT 'active',
  total_orders INT NOT NULL DEFAULT 0,
  total_spent BIGINT NOT NULL DEFAULT 0,
  joined_date DATE NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Orders
CREATE TABLE IF NOT EXISTS orders (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_email VARCHAR(150) NULL,
  status ENUM('pending','processing','shipped','completed','cancelled') NOT NULL DEFAULT 'pending',
  total_amount BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Order items
CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT NOT NULL,
  product_id INT NULL,
  product_name VARCHAR(200) NOT NULL,
  quantity INT NOT NULL,
  price BIGINT NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Vouchers
CREATE TABLE IF NOT EXISTS vouchers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  type ENUM('percentage','fixed_amount') NOT NULL,
  value INT NOT NULL,
  min_purchase BIGINT NOT NULL DEFAULT 0,
  max_discount BIGINT NULL,
  usage_limit INT NULL,
  used_count INT NOT NULL DEFAULT 0,
  start_date DATETIME NOT NULL,
  end_date DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Flash sales
CREATE TABLE IF NOT EXISTS flash_sales (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  discount_percentage INT NOT NULL,
  start_date DATETIME NOT NULL,
  end_date DATETIME NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Flash sale products mapping
CREATE TABLE IF NOT EXISTS flash_sale_products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  flash_sale_id INT NOT NULL,
  product_id INT NOT NULL,
  original_price BIGINT NOT NULL,
  flash_price BIGINT NOT NULL,
  CONSTRAINT fk_fsp_flash FOREIGN KEY (flash_sale_id) REFERENCES flash_sales(id) ON DELETE CASCADE,
  CONSTRAINT fk_fsp_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Free shipping promotions
CREATE TABLE IF NOT EXISTS free_shipping_promotions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  type ENUM('location','amount','category') NOT NULL,
  locations TEXT NULL,
  min_amount BIGINT NULL,
  categories TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  start_date DATETIME NOT NULL,
  end_date DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Widgets / Banners storage
CREATE TABLE IF NOT EXISTS widgets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  type ENUM('banner','widget') NOT NULL DEFAULT 'banner',
  file_path VARCHAR(500) NOT NULL,
  url VARCHAR(500) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS=1;

-- Categories Management SQL Schema
-- This script creates the categories table and related functionality

-- Create categories table
CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    parent_id INT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    image_url VARCHAR(500) NULL,
    meta_title VARCHAR(200) NULL,
    meta_description TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    -- Foreign key for parent category (for subcategories)
    CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL,
    
    -- Indexes for better performance
    INDEX idx_categories_slug (slug),
    INDEX idx_categories_parent (parent_id),
    INDEX idx_categories_active (is_active),
    INDEX idx_categories_sort (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert sample categories
INSERT INTO categories (name, description, slug, parent_id, sort_order, is_active, image_url) VALUES
('Electronics', 'Electronic devices and gadgets', 'electronics', NULL, 1, 1, '/images/categories/electronics.jpg'),
('Fashion', 'Clothing, shoes, and accessories', 'fashion', NULL, 2, 1, '/images/categories/fashion.jpg'),
('Home & Living', 'Home decor, furniture, and appliances', 'home-living', NULL, 3, 1, '/images/categories/home.jpg'),
('Sports & Outdoor', 'Sports equipment and outdoor gear', 'sports-outdoor', NULL, 4, 1, '/images/categories/sports.jpg'),
('Books & Media', 'Books, movies, music, and games', 'books-media', NULL, 5, 1, '/images/categories/books.jpg'),
('Health & Beauty', 'Health products and beauty items', 'health-beauty', NULL, 6, 1, '/images/categories/health.jpg'),

-- Subcategories for Electronics
('Smartphones', 'Mobile phones and accessories', 'smartphones', 1, 1, 1, NULL),
('Laptops', 'Laptops and computer accessories', 'laptops', 1, 2, 1, NULL),
('Tablets', 'Tablets and e-readers', 'tablets', 1, 3, 1, NULL),
('Audio', 'Headphones, speakers, and audio equipment', 'audio', 1, 4, 1, NULL),

-- Subcategories for Fashion
('Men Clothing', 'Clothing for men', 'men-clothing', 2, 1, 1, NULL),
('Women Clothing', 'Clothing for women', 'women-clothing', 2, 2, 1, NULL),
('Shoes', 'Footwear for all ages', 'shoes', 2, 3, 1, NULL),
('Accessories', 'Fashion accessories', 'accessories', 2, 4, 1, NULL),

-- Subcategories for Home & Living
('Furniture', 'Home and office furniture', 'furniture', 3, 1, 1, NULL),
('Kitchen', 'Kitchen appliances and utensils', 'kitchen', 3, 2, 1, NULL),
('Decoration', 'Home decoration items', 'decoration', 3, 3, 1, NULL);

-- Update products table to use category_id instead of category string
-- First, add the new column
ALTER TABLE products ADD COLUMN category_id INT NULL AFTER category;

-- Add foreign key constraint
ALTER TABLE products ADD CONSTRAINT fk_products_category 
FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL;

-- Update existing products to use category_id based on category name
UPDATE products p 
JOIN categories c ON LOWER(p.category) = LOWER(c.name) 
SET p.category_id = c.id;

-- Create index for better performance
ALTER TABLE products ADD INDEX idx_products_category (category_id);

-- Optional: You can drop the old category column after migration
-- ALTER TABLE products DROP COLUMN category;

-- Create a view for products with category information
CREATE OR REPLACE VIEW products_with_categories AS
SELECT 
    p.*,
    c.name as category_name,
    c.slug as category_slug,
    pc.name as parent_category_name,
    pc.slug as parent_category_slug
FROM products p
LEFT JOIN categories c ON p.category_id = c.id
LEFT JOIN categories pc ON c.parent_id = pc.id;

-- Create stored procedure to get category hierarchy
DELIMITER //
CREATE PROCEDURE GetCategoryHierarchy(IN category_id INT)
BEGIN
    WITH RECURSIVE category_path AS (
        -- Base case: start with the given category
        SELECT id, name, parent_id, 0 as level, name as path
        FROM categories 
        WHERE id = category_id
        
        UNION ALL
        
        -- Recursive case: get parent categories
        SELECT c.id, c.name, c.parent_id, cp.level + 1, CONCAT(c.name, ' > ', cp.path)
        FROM categories c
        INNER JOIN category_path cp ON c.id = cp.parent_id
    )
    SELECT * FROM category_path ORDER BY level DESC;
END //
DELIMITER ;

-- Create function to generate category slug
DELIMITER //
CREATE FUNCTION GenerateSlug(input_name VARCHAR(100)) 
RETURNS VARCHAR(100)
DETERMINISTIC
READS SQL DATA
BEGIN
    DECLARE slug VARCHAR(100);
    DECLARE counter INT DEFAULT 0;
    DECLARE base_slug VARCHAR(100);
    
    -- Convert to lowercase and replace spaces with hyphens
    SET base_slug = LOWER(TRIM(input_name));
    SET base_slug = REPLACE(base_slug, ' ', '-');
    SET base_slug = REPLACE(base_slug, '_', '-');
    
    -- Remove special characters (keep only alphanumeric and hyphens)
    SET base_slug = REGEXP_REPLACE(base_slug, '[^a-z0-9-]', '');
    
    -- Remove multiple consecutive hyphens
    SET base_slug = REGEXP_REPLACE(base_slug, '-+', '-');
    
    -- Remove leading/trailing hyphens
    SET base_slug = TRIM(BOTH '-' FROM base_slug);
    
    SET slug = base_slug;
    
    -- Check if slug exists and append number if needed
    WHILE EXISTS(SELECT 1 FROM categories WHERE slug = slug) DO
        SET counter = counter + 1;
        SET slug = CONCAT(base_slug, '-', counter);
    END WHILE;
    
    RETURN slug;
END //
DELIMITER ;
