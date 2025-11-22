-- ================================================
-- VERIFY AND CREATE WIDGETS TABLE
-- ================================================
-- Script untuk memverifikasi dan membuat tabel widgets jika belum ada

-- 1. Check if widgets table exists
SELECT 
    TABLE_NAME,
    ENGINE,
    TABLE_COLLATION,
    CREATE_TIME
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = 'bismarshop_admin' 
AND TABLE_NAME = 'widgets';

-- 2. Create widgets table if it doesn't exist
CREATE TABLE IF NOT EXISTS widgets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    type ENUM('banner','widget','promotion') NOT NULL DEFAULT 'banner',
    file_path VARCHAR(500) NOT NULL,
    url VARCHAR(500) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    -- Indexes for better performance
    INDEX idx_widgets_type (type),
    INDEX idx_widgets_active (is_active),
    INDEX idx_widgets_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Check table structure
DESCRIBE widgets;

-- 4. Insert sample widgets data
INSERT INTO widgets (title, type, file_path, url, is_active) VALUES
('Main Banner - Welcome', 'banner', 'public/uploads/banner-welcome.jpg', '/uploads/banner-welcome.jpg', 1),
('Promo Widget - Flash Sale', 'widget', 'public/uploads/widget-flash-sale.jpg', '/uploads/widget-flash-sale.jpg', 1),
('Banner - New Collection', 'banner', 'public/uploads/banner-collection.jpg', '/uploads/banner-collection.jpg', 1),
('Widget - Free Shipping', 'widget', 'public/uploads/widget-free-shipping.jpg', '/uploads/widget-free-shipping.jpg', 0),
('Promotion - Special Discount', 'promotion', 'public/uploads/promo-discount.jpg', '/uploads/promo-discount.jpg', 1)
ON DUPLICATE KEY UPDATE 
    title = VALUES(title),
    updated_at = CURRENT_TIMESTAMP;

-- 5. Verify data
SELECT 
    id,
    title,
    type,
    url,
    is_active,
    created_at
FROM widgets 
ORDER BY created_at DESC;

-- 6. Show statistics
SELECT 
    type,
    COUNT(*) as total,
    SUM(is_active) as active,
    COUNT(*) - SUM(is_active) as inactive
FROM widgets 
GROUP BY type
ORDER BY type;
