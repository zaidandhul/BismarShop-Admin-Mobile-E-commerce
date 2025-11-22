// ================================================
// TEST SCRIPT FOR CUSTOMERS API FUNCTIONALITY
// ================================================
// Run this script to test all customers-related functionality

const axios = require('axios');

// Configuration
const BASE_URL = 'http://localhost:3000';
const TEST_USER = {
    email: 'admin@bismarshop.com',
    password: 'admin123'
};

let authToken = '';

// Helper function to make API calls
async function apiCall(endpoint, method = 'GET', data = null, headers = {}) {
    try {
        const config = {
            method,
            url: `${BASE_URL}${endpoint}`,
            headers: {
                'Content-Type': 'application/json',
                ...headers
            }
        };
        
        if (authToken) {
            config.headers['Authorization'] = `Bearer ${authToken}`;
        }
        
        if (data) {
            config.data = data;
        }
        
        const response = await axios(config);
        return response.data;
    } catch (error) {
        console.error(`❌ API Error [${method} ${endpoint}]:`, error.response?.data || error.message);
        throw error;
    }
}

// Test functions
async function testLogin() {
    console.log('\n🔐 Testing login...');
    try {
        const response = await apiCall('/api/auth/login', 'POST', TEST_USER);
        if (response.success && response.token) {
            authToken = response.token;
            console.log('✅ Login successful');
            console.log(`   Token: ${authToken.substring(0, 20)}...`);
            return true;
        } else {
            console.log('❌ Login failed:', response.message);
            return false;
        }
    } catch (error) {
        console.log('❌ Login error:', error.message);
        return false;
    }
}

async function testGetCustomers() {
    console.log('\n📊 Testing get customers...');
    try {
        const response = await apiCall('/api/customers');
        if (response.success && Array.isArray(response.data)) {
            console.log(`✅ Get customers successful: ${response.data.length} customers found`);
            
            // Show sample data
            if (response.data.length > 0) {
                const sample = response.data[0];
                console.log('   Sample customer:', {
                    id: sample.id,
                    name: sample.name,
                    email: sample.email,
                    status: sample.status,
                    total_orders: sample.total_orders,
                    total_spent: sample.total_spent
                });
            }
            
            return response.data;
        } else {
            console.log('❌ Get customers failed:', response.message);
            return [];
        }
    } catch (error) {
        console.log('❌ Get customers error:', error.message);
        return [];
    }
}

async function testUpdateCustomerStatus(customers) {
    console.log('\n✏️ Testing update customer status...');
    
    if (!customers || customers.length === 0) {
        console.log('❌ No customers available for testing');
        return;
    }
    
    const testCustomer = customers[0];
    const originalStatus = testCustomer.status;
    const newStatus = originalStatus === 'active' ? 'inactive' : 'active';
    
    try {
        console.log(`   Updating customer ${testCustomer.id} (${testCustomer.name}) from ${originalStatus} to ${newStatus}`);
        
        const response = await apiCall(`/api/customers/${testCustomer.id}/status`, 'PUT', {
            status: newStatus
        });
        
        if (response.success) {
            console.log('✅ Update customer status successful');
            console.log(`   Customer ${testCustomer.id} status changed to ${newStatus}`);
            
            // Verify the change
            const updatedCustomers = await testGetCustomers();
            const updatedCustomer = updatedCustomers.find(c => c.id === testCustomer.id);
            
            if (updatedCustomer && updatedCustomer.status === newStatus) {
                console.log('✅ Status change verified in database');
                
                // Revert back to original status
                console.log(`   Reverting back to original status: ${originalStatus}`);
                const revertResponse = await apiCall(`/api/customers/${testCustomer.id}/status`, 'PUT', {
                    status: originalStatus
                });
                
                if (revertResponse.success) {
                    console.log('✅ Status reverted successfully');
                } else {
                    console.log('⚠️ Failed to revert status:', revertResponse.message);
                }
            } else {
                console.log('❌ Status change not reflected in database');
            }
        } else {
            console.log('❌ Update customer status failed:', response.message);
        }
    } catch (error) {
        console.log('❌ Update customer status error:', error.message);
    }
}

async function testInvalidStatusUpdate(customers) {
    console.log('\n🚫 Testing invalid status update...');
    
    if (!customers || customers.length === 0) {
        console.log('❌ No customers available for testing');
        return;
    }
    
    const testCustomer = customers[0];
    
    try {
        const response = await apiCall(`/api/customers/${testCustomer.id}/status`, 'PUT', {
            status: 'invalid_status'
        });
        
        if (response.success) {
            console.log('❌ Invalid status was accepted (this should not happen)');
        } else {
            console.log('✅ Invalid status properly rejected:', response.message);
        }
    } catch (error) {
        if (error.response?.status === 400) {
            console.log('✅ Invalid status properly rejected with 400 status');
        } else {
            console.log('❌ Unexpected error:', error.message);
        }
    }
}

async function testNonExistentCustomer() {
    console.log('\n👻 Testing non-existent customer update...');
    
    try {
        const response = await apiCall('/api/customers/99999/status', 'PUT', {
            status: 'active'
        });
        
        if (response.success) {
            console.log('❌ Non-existent customer update was accepted (this should not happen)');
        } else {
            console.log('✅ Non-existent customer properly rejected:', response.message);
        }
    } catch (error) {
        if (error.response?.status === 404) {
            console.log('✅ Non-existent customer properly rejected with 404 status');
        } else {
            console.log('❌ Unexpected error:', error.message);
        }
    }
}

async function testAuthRequired() {
    console.log('\n🔒 Testing authentication requirement...');
    
    const originalToken = authToken;
    authToken = ''; // Remove token
    
    try {
        const response = await apiCall('/api/customers');
        console.log('❌ API call without auth was accepted (this should not happen)');
    } catch (error) {
        if (error.response?.status === 401) {
            console.log('✅ Authentication properly required');
        } else {
            console.log('❌ Unexpected error:', error.message);
        }
    }
    
    authToken = originalToken; // Restore token
}

// Main test runner
async function runAllTests() {
    console.log('🚀 Starting Customers API Tests');
    console.log('================================');
    
    try {
        // Test 1: Login
        const loginSuccess = await testLogin();
        if (!loginSuccess) {
            console.log('\n❌ Cannot proceed without successful login');
            return;
        }
        
        // Test 2: Get customers
        const customers = await testGetCustomers();
        
        // Test 3: Update customer status
        await testUpdateCustomerStatus(customers);
        
        // Test 4: Invalid status update
        await testInvalidStatusUpdate(customers);
        
        // Test 5: Non-existent customer
        await testNonExistentCustomer();
        
        // Test 6: Authentication required
        await testAuthRequired();
        
        console.log('\n🎉 All tests completed!');
        console.log('================================');
        
    } catch (error) {
        console.error('\n💥 Test suite failed:', error.message);
    }
}

// Run tests if this file is executed directly
if (require.main === module) {
    runAllTests().then(() => {
        process.exit(0);
    }).catch((error) => {
        console.error('Test suite error:', error);
        process.exit(1);
    });
}

module.exports = {
    runAllTests,
    testLogin,
    testGetCustomers,
    testUpdateCustomerStatus
};
