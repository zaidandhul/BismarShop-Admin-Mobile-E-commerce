-- ================================================
-- SAMPLE WIDGETS DATA FOR BISMARSHOP ADMIN
-- ================================================
-- This script inserts sample widget/banner data into the widgets table

-- Clear existing sample data (optional)
-- DELETE FROM widgets WHERE id BETWEEN 1 AND 10;

-- Insert sample widgets and banners
INSERT INTO widgets (id, title, type, file_path, url, is_active, created_at) VALUES
-- Main Banners
(1, 'Welcome Banner - Grand Opening', 'banner', 'public/uploads/banner-welcome.jpg', '/uploads/banner-welcome.jpg', 1, '2023-09-01 10:00:00'),
(2, 'New Collection Banner', 'banner', 'public/uploads/banner-collection.jpg', '/uploads/banner-collection.jpg', 1, '2023-09-05 14:30:00'),
(3, 'Holiday Sale Banner', 'banner', 'public/uploads/banner-holiday.jpg', '/uploads/banner-holiday.jpg', 1, '2023-09-10 09:15:00'),

-- Promotional Widgets
(4, 'Flash Sale Widget', 'widget', 'public/uploads/widget-flash-sale.jpg', '/uploads/widget-flash-sale.jpg', 1, '2023-09-02 11:20:00'),
(5, 'Free Shipping Widget', 'widget', 'public/uploads/widget-free-shipping.jpg', '/uploads/widget-free-shipping.jpg', 1, '2023-09-03 16:45:00'),
(6, 'Customer Reviews Widget', 'widget', 'public/uploads/widget-reviews.jpg', '/uploads/widget-reviews.jpg', 0, '2023-09-04 13:10:00'),

-- Promotional Banners
(7, 'Special Discount Promotion', 'promotion', 'public/uploads/promo-discount.jpg', '/uploads/promo-discount.jpg', 1, '2023-09-06 08:30:00'),
(8, 'Buy One Get One Promotion', 'promotion', 'public/uploads/promo-bogo.jpg', '/uploads/promo-bogo.jpg', 1, '2023-09-07 15:20:00'),
(9, 'Membership Program Promotion', 'promotion', 'public/uploads/promo-membership.jpg', '/uploads/promo-membership.jpg', 0, '2023-09-08 12:40:00'),

-- Seasonal Banners
(10, 'Back to School Banner', 'banner', 'public/uploads/banner-school.jpg', '/uploads/banner-school.jpg', 0, '2023-09-09 10:55:00')

ON DUPLICATE KEY UPDATE 
    title = VALUES(title),
    type = VALUES(type),
    is_active = VALUES(is_active),
    updated_at = CURRENT_TIMESTAMP;

-- Reset AUTO_INCREMENT to continue from 11
ALTER TABLE widgets AUTO_INCREMENT = 11;

-- ================================================
-- SUMMARY OF INSERTED DATA:
-- ================================================
-- Total Widgets: 10
-- Active Widgets: 7 (70%)
-- Inactive Widgets: 3 (30%)
-- 
-- Type Distribution:
-- - Banners: 4 items (40%)
-- - Widgets: 3 items (30%)
-- - Promotions: 3 items (30%)
--
-- Status Distribution:
-- - Active: 7 items
-- - Inactive: 3 items
-- ================================================

-- Optional: View the inserted data
SELECT 
    id,
    title,
    type,
    CASE 
        WHEN is_active = 1 THEN 'Active'
        ELSE 'Inactive'
    END as status,
    created_at
FROM widgets 
ORDER BY created_at DESC;

-- Statistics query
SELECT 
    type,
    COUNT(*) as total,
    SUM(is_active) as active,
    COUNT(*) - SUM(is_active) as inactive,
    ROUND(SUM(is_active) * 100.0 / COUNT(*), 1) as active_percentage
FROM widgets 
GROUP BY type 
ORDER BY type;
