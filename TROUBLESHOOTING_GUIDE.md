# 🔧 Troubleshooting Guide - Customers Management System

## 🚨 Common Issues & Solutions

### 1. Database Connection Issues

#### Problem: "Database connection failed"
**Symptoms:**
- Error loading customers
- API endpoints returning empty data
- Console shows database connection errors

**Solutions:**
```bash
# 1. Check database service
# Windows (XAMPP):
- Start Apache and MySQL in XAMPP Control Panel

# 2. Verify database exists
mysql -u root -p
USE bismarshop_admin;
SHOW TABLES;

# 3. Check .env file
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=bismarshop_admin

# 4. Run database verification
node verify_database.js
```

#### Problem: "Table 'customers' doesn't exist"
**Solution:**
```sql
-- Run the table creation script
mysql -u root -p bismarshop_admin < sql/verify_customers_table.sql

-- Or create manually:
CREATE TABLE customers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NULL,
    phone VARCHAR(50) NULL,
    address TEXT NULL,
    status ENUM('active', 'inactive', 'banned') NOT NULL DEFAULT 'active',
    total_orders INT NOT NULL DEFAULT 0,
    total_spent BIGINT NOT NULL DEFAULT 0,
    joined_date DATE NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 2. Frontend Issues

#### Problem: Customers section not loading
**Check List:**
- [ ] Server is running (`npm start`)
- [ ] User is logged in
- [ ] Browser console for JavaScript errors
- [ ] Network tab shows API calls

**Debug Steps:**
```javascript
// Open browser console and run:
console.log('Testing customers load...');
loadCustomers();

// Check if elements exist:
console.log('Table body:', document.getElementById('customersTableBody'));
console.log('Search input:', document.getElementById('customerSearch'));
```

#### Problem: Status dropdown not working
**Common Causes:**
1. **Bootstrap JS not loaded**
   ```html
   <!-- Ensure this is in index.html -->
   <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/js/bootstrap.bundle.min.js"></script>
   ```

2. **JavaScript function missing**
   ```javascript
   // Check if function exists:
   console.log(typeof updateCustomerStatus);
   // Should return "function"
   ```

3. **API endpoint not responding**
   ```javascript
   // Test API directly:
   fetch('/api/customers/1/status', {
       method: 'PUT',
       headers: {
           'Content-Type': 'application/json',
           'Authorization': 'Bearer ' + localStorage.getItem('token')
       },
       body: JSON.stringify({ status: 'inactive' })
   }).then(r => r.json()).then(console.log);
   ```

### 3. API Issues

#### Problem: 401 Unauthorized errors
**Solution:**
```javascript
// Check if user is logged in:
console.log('Token:', localStorage.getItem('token'));

// If no token, login again:
// Go to login page and authenticate
```

#### Problem: Status update fails
**Debug Steps:**
1. **Check server logs**
   ```bash
   # Look for error messages in server console
   ```

2. **Verify request format**
   ```javascript
   // Correct format:
   {
       "status": "active" // or "inactive" or "banned"
   }
   ```

3. **Check customer ID**
   ```sql
   -- Verify customer exists:
   SELECT * FROM customers WHERE id = 1;
   ```

### 4. Responsive Design Issues

#### Problem: Table not responsive on mobile
**Check:**
1. **Bootstrap CSS loaded**
   ```html
   <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/css/bootstrap.min.css" rel="stylesheet">
   ```

2. **Responsive classes applied**
   ```html
   <td class="d-none d-md-table-cell">Email</td>
   <td class="d-none d-lg-table-cell">Phone</td>
   ```

3. **Custom CSS loaded**
   ```html
   <link href="styles.css" rel="stylesheet">
   ```

### 5. Sample Data Issues

#### Problem: No customers showing
**Solution:**
```sql
-- Import sample data:
mysql -u root -p bismarshop_admin < sql/sample_customers.sql

-- Or check if data exists:
SELECT COUNT(*) FROM customers;

-- If empty, add test customer:
INSERT INTO customers (name, email, phone, status, total_orders, total_spent) 
VALUES ('Test Customer', 'test@example.com', '+62812345678', 'active', 5, 1000000);
```

## 🛠️ Debugging Tools

### 1. Browser Console Commands
```javascript
// Check customers data
console.log('Customers:', customers);
console.log('Filtered customers:', filteredCustomers);

// Test functions
loadCustomers();
updateCustomersStats();
filterCustomers();

// Check DOM elements
console.log('Required elements check:');
['customersTableBody', 'totalCustomersCount', 'customerSearch'].forEach(id => {
    console.log(id + ':', !!document.getElementById(id));
});
```

### 2. Network Debugging
```javascript
// Monitor API calls
const originalFetch = window.fetch;
window.fetch = function(...args) {
    console.log('API Call:', args[0]);
    return originalFetch.apply(this, args)
        .then(response => {
            console.log('API Response:', response.status, response.statusText);
            return response;
        });
};
```

### 3. Server-side Debugging
```javascript
// Add to server.js for debugging:
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
});
```

## 🔍 Step-by-Step Verification

### Step 1: Basic Setup
```bash
# 1. Check Node.js version
node --version  # Should be 14+ 

# 2. Install dependencies
npm install

# 3. Check .env file
cat .env  # Should have all required variables

# 4. Start server
npm start  # Should start without errors
```

### Step 2: Database Verification
```bash
# 1. Run database verification script
node verify_database.js

# 2. Import sample data if needed
mysql -u root -p bismarshop_admin < sql/sample_customers.sql

# 3. Test API endpoints
node test_customers_api.js
```

### Step 3: Frontend Testing
```bash
# 1. Open browser to http://localhost:3000
# 2. Login with admin credentials
# 3. Navigate to Customers section
# 4. Test all features:
#    - Search customers
#    - Filter by status  
#    - Change customer status
#    - Pagination
```

## 📋 Feature Checklist

### ✅ Must Work Features
- [ ] Load customers list
- [ ] Display customer statistics
- [ ] Search customers by name/email/phone
- [ ] Filter customers by status
- [ ] Sort customers by different criteria
- [ ] **Change customer status (main feature)**
- [ ] Pagination navigation
- [ ] Responsive design on mobile/tablet
- [ ] Loading states
- [ ] Error handling

### 🔧 Testing Each Feature

#### 1. Load Customers
```javascript
// Should populate table with customer data
loadCustomers();
// Check: Table shows customers, stats updated
```

#### 2. Search Functionality
```javascript
// Type in search box, should filter results
document.getElementById('customerSearch').value = 'Ahmad';
filterCustomers();
// Check: Only matching customers shown
```

#### 3. Status Update (MAIN FEATURE)
```javascript
// Click status dropdown, select new status
updateCustomerStatus(1, 'inactive');
// Check: Status changed, confirmation shown, stats updated
```

#### 4. Responsive Design
```javascript
// Resize browser window
// Check: Columns hide/show appropriately
// Check: Mobile layout works
```

## 🚨 Emergency Fixes

### If nothing works:
1. **Reset database:**
   ```sql
   DROP TABLE IF EXISTS customers;
   ```
   Then run `sql/verify_customers_table.sql`

2. **Clear browser cache:**
   - Press Ctrl+Shift+R (hard refresh)
   - Clear localStorage: `localStorage.clear()`

3. **Restart everything:**
   ```bash
   # Stop server (Ctrl+C)
   # Restart XAMPP
   # Start server again
   npm start
   ```

## 📞 Getting Help

### Debug Information to Collect:
1. **Browser Console Errors**
2. **Network Tab (Failed requests)**  
3. **Server Console Output**
4. **Database Query Results**
5. **Environment Variables**

### Quick Health Check:
```bash
# Run complete verification
node run_complete_verification.js

# Check server status
curl http://localhost:3000/api/auth/status

# Check database
mysql -u root -p -e "SELECT COUNT(*) FROM bismarshop_admin.customers;"
```

---

**💡 Remember:** The main feature is the ability to edit customer status through the dropdown in the Status column. If this works, the implementation is successful!
