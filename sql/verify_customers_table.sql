-- ================================================
-- VERIFY AND FIX CUSTOMERS TABLE STRUCTURE
-- ================================================
-- Script untuk memverifikasi dan memperbaiki struktur tabel customers

-- 1. Check if customers table exists
SELECT 
    TABLE_NAME,
    ENGINE,
    TABLE_COLLATION,
    CREATE_TIME
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = 'bismarshop_admin' 
AND TABLE_NAME = 'customers';

-- 2. Check table structure
DESCRIBE customers;

-- 3. Create customers table if it doesn't exist
CREATE TABLE IF NOT EXISTS customers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NULL,
    phone VARCHAR(50) NULL,
    address TEXT NULL,
    status ENUM('active', 'inactive', 'banned') NOT NULL DEFAULT 'active',
    total_orders INT NOT NULL DEFAULT 0,
    total_spent BIGINT NOT NULL DEFAULT 0,
    joined_date DATE NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_status (status),
    INDEX idx_email (email),
    INDEX idx_phone (phone),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Add missing columns if they don't exist
-- (These will fail silently if columns already exist)
ALTER TABLE customers 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

-- 5. Add indexes for better performance
ALTER TABLE customers 
ADD INDEX IF NOT EXISTS idx_status (status),
ADD INDEX IF NOT EXISTS idx_email (email),
ADD INDEX IF NOT EXISTS idx_phone (phone),
ADD INDEX IF NOT EXISTS idx_created_at (created_at);

-- 6. Update existing records to have proper joined_date if null
UPDATE customers 
SET joined_date = DATE(created_at) 
WHERE joined_date IS NULL AND created_at IS NOT NULL;

-- 7. Verify data integrity
SELECT 
    status,
    COUNT(*) as count,
    MIN(created_at) as earliest_customer,
    MAX(created_at) as latest_customer,
    SUM(total_orders) as total_orders_sum,
    SUM(total_spent) as total_revenue
FROM customers 
GROUP BY status;

-- 8. Show sample data
SELECT 
    id, 
    name, 
    email, 
    phone, 
    status, 
    total_orders, 
    total_spent, 
    joined_date,
    created_at
FROM customers 
ORDER BY id 
LIMIT 10;
