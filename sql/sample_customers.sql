-- ================================================
-- SAMPLE CUSTOMERS DATA FOR BISMARSHOP ADMIN
-- ================================================
-- This script inserts sample customer data into the customers table
-- Run this script after creating the database schema

-- Clear existing sample data (optional - remove if you want to keep existing data)
-- DELETE FROM customers WHERE id BETWEEN 1 AND 50;

-- Insert comprehensive sample customer data
INSERT INTO customers (id, name, email, phone, address, status, total_orders, total_spent, joined_date, created_at) VALUES
-- Active Customers (High Value)
(1, 'Ahmad Rizki Pratama', 'ahmad.rizki@email.com', '+62812-3456-7890', 'Jl. Sudirman No. 45, Jakarta Pusat, DKI Jakarta', 'active', 15, 45750000, '2023-01-15', '2023-01-15 10:30:00'),
(2, 'Siti Nurhaliza', 'siti.nurhaliza@gmail.com', '+62821-9876-5432', 'Jl. Gatot Subroto No. 123, Bandung, Jawa Barat', 'active', 12, 38900000, '2023-02-20', '2023-02-20 14:20:00'),
(3, 'Budi Santoso', 'budi.santoso@yahoo.com', '+62813-5555-7777', 'Jl. Diponegoro No. 67, Surabaya, Jawa Timur', 'active', 18, 52300000, '2023-01-10', '2023-01-10 09:15:00'),
(4, 'Maya Sari Dewi', 'maya.sari@outlook.com', '+62856-1234-5678', 'Jl. Ahmad Yani No. 89, Yogyakarta, DIY', 'active', 9, 27650000, '2023-03-05', '2023-03-05 16:45:00'),
(5, 'Rudi Hermawan', 'rudi.hermawan@gmail.com', '+62817-9999-1111', 'Jl. Veteran No. 34, Medan, Sumatera Utara', 'active', 21, 63200000, '2022-12-18', '2022-12-18 11:30:00'),

-- Active Customers (Medium Value)
(6, 'Indira Putri', 'indira.putri@email.com', '+62822-4444-6666', 'Jl. Pahlawan No. 56, Semarang, Jawa Tengah', 'active', 7, 18750000, '2023-04-12', '2023-04-12 13:20:00'),
(7, 'Eko Prasetyo', 'eko.prasetyo@gmail.com', '+62831-7777-3333', 'Jl. Merdeka No. 78, Malang, Jawa Timur', 'active', 5, 14200000, '2023-05-08', '2023-05-08 15:10:00'),
(8, 'Dewi Lestari', 'dewi.lestari@yahoo.com', '+62845-2222-8888', 'Jl. Kartini No. 23, Denpasar, Bali', 'active', 8, 22100000, '2023-03-22', '2023-03-22 10:45:00'),
(9, 'Agus Setiawan', 'agus.setiawan@gmail.com', '+62819-6666-4444', 'Jl. Pemuda No. 12, Palembang, Sumatera Selatan', 'active', 6, 16800000, '2023-06-01', '2023-06-01 12:30:00'),
(10, 'Rina Maharani', 'rina.maharani@email.com', '+62838-1111-9999', 'Jl. Hayam Wuruk No. 45, Balikpapan, Kalimantan Timur', 'active', 11, 31500000, '2023-02-14', '2023-02-14 08:20:00'),

-- Active Customers (Regular Value)
(11, 'Fajar Nugroho', 'fajar.nugroho@gmail.com', '+62852-5555-2222', 'Jl. Gajah Mada No. 67, Pontianak, Kalimantan Barat', 'active', 4, 9200000, '2023-07-10', '2023-07-10 14:15:00'),
(12, 'Lina Marlina', 'lina.marlina@yahoo.com', '+62823-8888-1111', 'Jl. Cendrawasih No. 89, Makassar, Sulawesi Selatan', 'active', 3, 7500000, '2023-08-05', '2023-08-05 16:40:00'),
(13, 'Doni Kurniawan', 'doni.kurniawan@gmail.com', '+62814-3333-7777', 'Jl. Flamboyan No. 34, Banjarmasin, Kalimantan Selatan', 'active', 5, 12300000, '2023-06-20', '2023-06-20 11:25:00'),
(14, 'Sari Wulandari', 'sari.wulandari@email.com', '+62857-7777-5555', 'Jl. Melati No. 56, Pekanbaru, Riau', 'active', 2, 5800000, '2023-09-12', '2023-09-12 09:50:00'),
(15, 'Hendra Wijaya', 'hendra.wijaya@outlook.com', '+62829-2222-6666', 'Jl. Mawar No. 78, Batam, Kepulauan Riau', 'active', 6, 15400000, '2023-05-25', '2023-05-25 13:35:00'),

-- Inactive Customers (Previously Active)
(16, 'Ratna Sari', 'ratna.sari@gmail.com', '+62815-9999-3333', 'Jl. Anggrek No. 23, Jambi, Jambi', 'inactive', 8, 19200000, '2022-11-08', '2022-11-08 10:15:00'),
(17, 'Bambang Sutrisno', 'bambang.sutrisno@yahoo.com', '+62832-4444-8888', 'Jl. Kenanga No. 45, Padang, Sumatera Barat', 'inactive', 5, 11700000, '2022-10-22', '2022-10-22 15:20:00'),
(18, 'Wati Suryani', 'wati.suryani@email.com', '+62846-1111-5555', 'Jl. Dahlia No. 67, Samarinda, Kalimantan Timur', 'inactive', 3, 6900000, '2022-12-05', '2022-12-05 12:45:00'),
(19, 'Joko Widodo', 'joko.widodo@gmail.com', '+62820-7777-2222', 'Jl. Teratai No. 89, Manado, Sulawesi Utara', 'inactive', 7, 16500000, '2022-09-18', '2022-09-18 14:30:00'),
(20, 'Nurul Hidayah', 'nurul.hidayah@outlook.com', '+62858-5555-9999', 'Jl. Seroja No. 12, Kupang, Nusa Tenggara Timur', 'inactive', 4, 8800000, '2023-01-30', '2023-01-30 11:10:00'),

-- More Inactive Customers
(21, 'Andi Prasetya', 'andi.prasetya@gmail.com', '+62833-6666-1111', 'Jl. Bougenville No. 34, Ambon, Maluku', 'inactive', 2, 4200000, '2023-03-15', '2023-03-15 16:25:00'),
(22, 'Sri Mulyani', 'sri.mulyani@yahoo.com', '+62847-2222-7777', 'Jl. Kamboja No. 56, Jayapura, Papua', 'inactive', 6, 13400000, '2022-08-12', '2022-08-12 09:40:00'),
(23, 'Teguh Santoso', 'teguh.santoso@email.com', '+62821-8888-4444', 'Jl. Sakura No. 78, Banda Aceh, Aceh', 'inactive', 1, 2100000, '2023-07-28', '2023-07-28 13:55:00'),

-- Banned Customers (Problematic Cases)
(24, 'Budi Setiawan', 'budi.setiawan.spam@gmail.com', '+62812-1111-2222', 'Jl. Cemara No. 23, Bengkulu, Bengkulu', 'banned', 3, 1500000, '2023-02-08', '2023-02-08 10:20:00'),
(25, 'Sinta Dewi', 'sinta.dewi.fake@yahoo.com', '+62834-3333-5555', 'Jl. Pinus No. 45, Gorontalo, Gorontalo', 'banned', 2, 800000, '2023-04-18', '2023-04-18 14:15:00'),
(26, 'Riko Pratama', 'riko.fraud@email.com', '+62848-7777-8888', 'Jl. Jati No. 67, Kendari, Sulawesi Tenggara', 'banned', 1, 500000, '2023-06-05', '2023-06-05 11:30:00'),

-- New Active Customers (Recent Joiners)
(27, 'Putri Ayu Lestari', 'putri.ayu@gmail.com', '+62855-4444-1111', 'Jl. Matahari No. 89, Mataram, Nusa Tenggara Barat', 'active', 1, 2800000, '2023-09-15', '2023-09-15 15:45:00'),
(28, 'Arif Rahman', 'arif.rahman@outlook.com', '+62826-9999-6666', 'Jl. Bintang No. 12, Ternate, Maluku Utara', 'active', 2, 5600000, '2023-09-20', '2023-09-20 12:20:00'),
(29, 'Diana Sari', 'diana.sari@gmail.com', '+62839-2222-3333', 'Jl. Rembulan No. 34, Sorong, Papua Barat', 'active', 1, 3200000, '2023-09-25', '2023-09-25 16:10:00'),
(30, 'Yudi Prasetyo', 'yudi.prasetyo@yahoo.com', '+62850-5555-7777', 'Jl. Fajar No. 56, Mamuju, Sulawesi Barat', 'active', 3, 8100000, '2023-09-18', '2023-09-18 10:35:00'),

-- VIP Customers (Very High Value)
(31, 'Dr. Susanto Wijaya', 'susanto.wijaya@gmail.com', '+62811-1111-1111', 'Jl. Menteng Raya No. 88, Jakarta Pusat, DKI Jakarta', 'active', 25, 125000000, '2022-06-10', '2022-06-10 09:00:00'),
(32, 'Ibu Kartini Sari', 'kartini.sari@email.com', '+62812-2222-2222', 'Jl. Kemang Raya No. 99, Jakarta Selatan, DKI Jakarta', 'active', 30, 150000000, '2022-05-15', '2022-05-15 14:30:00'),
(33, 'Pak Habibie Rahman', 'habibie.rahman@outlook.com', '+62813-3333-3333', 'Jl. Senopati No. 77, Jakarta Selatan, DKI Jakarta', 'active', 22, 98500000, '2022-07-20', '2022-07-20 11:45:00'),

-- Regular Active Customers (Continued)
(34, 'Fitri Handayani', 'fitri.handayani@gmail.com', '+62824-4444-5555', 'Jl. Dirgantara No. 25, Cirebon, Jawa Barat', 'active', 4, 10200000, '2023-08-10', '2023-08-10 13:25:00'),
(35, 'Rizal Ramadhan', 'rizal.ramadhan@yahoo.com', '+62835-6666-7777', 'Jl. Garuda No. 47, Tasikmalaya, Jawa Barat', 'active', 5, 13800000, '2023-07-22', '2023-07-22 15:50:00'),
(36, 'Mega Putri', 'mega.putri@email.com', '+62849-8888-9999', 'Jl. Elang No. 69, Purwokerto, Jawa Tengah', 'active', 3, 7900000, '2023-08-28', '2023-08-28 12:15:00'),
(37, 'Dimas Prasetyo', 'dimas.prasetyo@gmail.com', '+62827-1111-2222', 'Jl. Rajawali No. 91, Tegal, Jawa Tengah', 'active', 6, 16700000, '2023-06-14', '2023-06-14 10:40:00'),
(38, 'Anita Sari', 'anita.sari@outlook.com', '+62840-3333-4444', 'Jl. Merpati No. 13, Kediri, Jawa Timur', 'active', 7, 19300000, '2023-05-30', '2023-05-30 14:05:00'),

-- More Inactive Customers
(39, 'Gunawan Santoso', 'gunawan.santoso@yahoo.com', '+62851-5555-6666', 'Jl. Nuri No. 35, Blitar, Jawa Timur', 'inactive', 2, 4700000, '2023-04-05', '2023-04-05 16:20:00'),
(40, 'Ratih Permata', 'ratih.permata@gmail.com', '+62828-7777-8888', 'Jl. Kakatua No. 57, Madiun, Jawa Timur', 'inactive', 4, 9100000, '2023-02-28', '2023-02-28 11:55:00'),

-- Recent Active Customers
(41, 'Kevin Adiputra', 'kevin.adiputra@email.com', '+62841-9999-1111', 'Jl. Teknologi No. 15, Tangerang, Banten', 'active', 2, 6400000, '2023-09-08', '2023-09-08 09:30:00'),
(42, 'Laras Setiawati', 'laras.setiawati@gmail.com', '+62852-2222-3333', 'Jl. Inovasi No. 37, Depok, Jawa Barat', 'active', 1, 3500000, '2023-09-22', '2023-09-22 15:15:00'),
(43, 'Bayu Aji Pangestu', 'bayu.aji@outlook.com', '+62829-4444-5555', 'Jl. Digital No. 59, Bogor, Jawa Barat', 'active', 3, 8700000, '2023-09-05', '2023-09-05 12:45:00'),

-- Additional Inactive Customers
(44, 'Siska Maharani', 'siska.maharani@yahoo.com', '+62842-6666-7777', 'Jl. Harmoni No. 81, Bekasi, Jawa Barat', 'inactive', 5, 11200000, '2022-12-20', '2022-12-20 14:25:00'),
(45, 'Wahyu Kurniawan', 'wahyu.kurniawan@gmail.com', '+62853-8888-9999', 'Jl. Sejahtera No. 03, Serang, Banten', 'inactive', 3, 6800000, '2023-01-12', '2023-01-12 10:50:00'),

-- Final Active Customers
(46, 'Nadia Putri Utami', 'nadia.putri@email.com', '+62830-1111-2222', 'Jl. Masa Depan No. 25, Cilegon, Banten', 'active', 4, 11500000, '2023-08-15', '2023-08-15 13:40:00'),
(47, 'Irfan Hakim', 'irfan.hakim@gmail.com', '+62843-3333-4444', 'Jl. Progres No. 47, Sukabumi, Jawa Barat', 'active', 2, 5200000, '2023-09-10', '2023-09-10 16:05:00'),
(48, 'Vina Melinda', 'vina.melinda@outlook.com', '+62854-5555-6666', 'Jl. Sukses No. 69, Karawang, Jawa Barat', 'active', 6, 17800000, '2023-07-18', '2023-07-18 11:20:00'),

-- Last Customers
(49, 'Yoga Pratama', 'yoga.pratama@yahoo.com', '+62831-7777-8888', 'Jl. Prestasi No. 91, Purwakarta, Jawa Barat', 'active', 1, 2900000, '2023-09-28', '2023-09-28 14:55:00'),
(50, 'Citra Dewi Sari', 'citra.dewi@gmail.com', '+62844-9999-1111', 'Jl. Harapan No. 13, Subang, Jawa Barat', 'active', 3, 7600000, '2023-09-12', '2023-09-12 12:10:00');

-- Reset AUTO_INCREMENT to continue from 51
ALTER TABLE customers AUTO_INCREMENT = 51;

-- ================================================
-- SUMMARY OF INSERTED DATA:
-- ================================================
-- Total Customers: 50
-- Active Customers: 35 (70%)
-- Inactive Customers: 12 (24%)
-- Banned Customers: 3 (6%)
-- 
-- Value Distribution:
-- - VIP Customers (>50M): 3 customers
-- - High Value (20M-50M): 8 customers  
-- - Medium Value (10M-20M): 12 customers
-- - Regular Value (<10M): 27 customers
--
-- Geographic Distribution: Covers major cities across Indonesia
-- Join Date Range: From June 2022 to September 2023
-- ================================================

-- Optional: View the inserted data
-- SELECT 
--     status,
--     COUNT(*) as count,
--     ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM customers), 1) as percentage,
--     SUM(total_spent) as total_revenue,
--     AVG(total_spent) as avg_spent_per_customer,
--     SUM(total_orders) as total_orders
-- FROM customers 
-- GROUP BY status 
-- ORDER BY count DESC;
