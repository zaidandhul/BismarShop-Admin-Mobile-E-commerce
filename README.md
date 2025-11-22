# BismarShop Admin E-commerce Dashboard

A comprehensive e-commerce admin panel for BismarShop, built with modern web technologies and featuring a solid red color scheme. This application provides full database integration with MySQL and includes advanced features for managing products, orders, customers, vouchers, and flash sales.

## 🚀 Features Overview

### ✅ Core Features
- **Dashboard Overview**: Real-time statistics and recent orders
- **Product Management**: Full CRUD operations with image upload
- **Order Management**: View and update order statuses
- **Customer Management**: Customer information and analytics
- **Vouchers System**: Create and manage discount vouchers
- **Flash Sales**: Time-limited promotional campaigns
- **Sales Analytics**: Interactive charts and reports
- **Authentication System**: Secure login/logout with session management
- **Responsive Design**: Mobile-friendly interface
- **Database Integration**: Full MySQL connectivity

### 🎯 New Database-Connected Features
- **MySQL Database**: Fully integrated with proper schema
- **Vouchers Management**: Create percentage or fixed-amount discounts
- **Flash Sales**: Time-based promotional campaigns
- **Enhanced Analytics**: Real-time data from database
- **Improved UI/UX**: Better responsive design and layout

## 📋 Setup Instructions

### 1. Prerequisites
Make sure you have installed:
- **Node.js** (version 14 or newer)
- **npm** (usually comes with Node.js)
- **MySQL Server** (version 5.7 or newer)

### 2. Database Setup

#### Option A: Quick Setup (Recommended)
```bash
# Clone or navigate to the project directory
cd "d:\DOKUMEN MAGANG\AdminEcommercee\AdminEcommerce"

# Install dependencies and initialize database
npm run setup
```

#### Option B: Manual Setup
```bash
# Install dependencies
npm install

# Initialize database
npm run init-db

# Start the server
npm start
```

### 3. Database Configuration
Create a `.env` file in the project root with your MySQL credentials:
```env
# MySQL connection
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=bismarshop
DB_CONN_LIMIT=10

# App
PORT=3000
```

### 4. Access the Application
Open your browser and visit: `http://localhost:3000`

### 5. Login Credentials
- **Username:** `admin`
- **Password:** `admin123`

Alternative account:
- **Username:** `manager`
- **Password:** `manager123`

## ✅ Features

### 🎯 Completed Features
- **Dashboard Overview**: Real-time statistics and recent orders
- **Product Management**: Full CRUD operations for products
- **Order Management**: View and update order statuses
- **Customer Management**: Customer information and analytics
- **Sales Analytics**: Interactive charts and reports
- **Authentication System**: Secure login/logout with session management
- **Responsive Design**: Mobile-friendly interface
- **Modern UI**: BismarShop design with solid red theme

### 🚀 Key Functionalities
- Add, edit, and delete products
- Manage product categories and inventory
- Track order statuses (pending, processing, shipped, completed, cancelled)
- View customer information and purchase history
- Real-time dashboard statistics
- Sales analytics with charts
- Secure authentication system
- Responsive navigation and layout

## 🛠 Technology Stack

- **Frontend**: HTML5, CSS3, JavaScript (ES6+)
- **Backend**: Node.js with Express.js
- **UI Framework**: Bootstrap 5
- **Icons**: Font Awesome 6
- **Charts**: Chart.js
- **Styling**: Custom CSS with BismarShop red color scheme

## 📁 Project Structure

```
AdminEcommerce/
├── public/
│   ├── index.html      # Main dashboard HTML
│   ├── login.html      # Login page
│   ├── styles.css      # Custom CSS styles
│   └── script.js       # Frontend JavaScript
├── server.js           # Express.js server
├── package.json        # Dependencies and scripts
└── README.md          # This file
```

## 🔧 Troubleshooting

### Jika npm start gagal:
1. Pastikan semua file ada di folder yang benar
2. Jalankan `npm install` terlebih dahulu
3. Periksa apakah port 3000 sudah digunakan aplikasi lain

### Jika tidak bisa login:
1. Pastikan menggunakan credentials yang benar
2. Periksa console browser untuk error
3. Restart server jika diperlukan

## 🎨 Color Scheme
- **Primary Red**: `#dc2626`
- **Light Red**: `#ef4444` 
- **Dark Red**: `#b91c1c`

## 🔐 Security Features
- Token-based authentication
- Protected API endpoints
- Session management
- Automatic logout on token expiration

## 📱 Browser Support
- Chrome (recommended)
- Firefox
- Safari
- Edge
- Mobile browsers

## 🚀 Quick Start Commands

```bash
# Install dependencies
npm install

# Start development server
npm start

# Access application
# Open http://localhost:3000 in browser
```

## 📞 Support
Jika mengalami masalah, periksa:
1. Console browser untuk error JavaScript
2. Terminal untuk error server
3. Pastikan semua file sudah dibuat dengan benar

## 📝 License
MIT License - bebas digunakan untuk pembelajaran atau komersial.
