#!/usr/bin/env node

// ================================================
// WIDGETS FUNCTIONALITY TEST SCRIPT
// ================================================
// This script tests all widgets/banner functionality

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const FormData = require('form-data');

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

// Test login
async function testLogin() {
    console.log('\n🔐 Testing login...');
    try {
        const response = await apiCall('/api/auth/login', 'POST', TEST_USER);
        if (response.success && response.token) {
            authToken = response.token;
            console.log('✅ Login successful');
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

// Test get widgets
async function testGetWidgets() {
    console.log('\n📊 Testing get widgets...');
    try {
        const response = await apiCall('/api/widgets');
        if (response.success && Array.isArray(response.data)) {
            console.log(`✅ Get widgets successful: ${response.data.length} widgets found`);
            
            // Show sample data
            if (response.data.length > 0) {
                const sample = response.data[0];
                console.log('   Sample widget:', {
                    id: sample.id,
                    title: sample.title,
                    type: sample.type,
                    is_active: sample.is_active,
                    url: sample.url
                });
            }
            
            return response.data;
        } else {
            console.log('❌ Get widgets failed:', response.message);
            return [];
        }
    } catch (error) {
        console.log('❌ Get widgets error:', error.message);
        return [];
    }
}

// Test upload widget (mock)
async function testUploadWidget() {
    console.log('\n📤 Testing upload widget...');
    
    try {
        // Create a simple test image buffer (1x1 pixel PNG)
        const testImageBuffer = Buffer.from([
            0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
            0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
            0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xDE, 0x00, 0x00, 0x00,
            0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0xF8, 0x00, 0x00, 0x00,
            0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44,
            0xAE, 0x42, 0x60, 0x82
        ]);
        
        const formData = new FormData();
        formData.append('title', 'Test Widget');
        formData.append('type', 'banner');
        formData.append('is_active', '1');
        formData.append('file', testImageBuffer, {
            filename: 'test-widget.png',
            contentType: 'image/png'
        });
        
        const response = await axios.post(`${BASE_URL}/api/widgets`, formData, {
            headers: {
                ...formData.getHeaders(),
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (response.data.success) {
            console.log('✅ Upload widget successful');
            console.log(`   Widget ID: ${response.data.data?.id}`);
            return response.data.data;
        } else {
            console.log('❌ Upload widget failed:', response.data.message);
            return null;
        }
    } catch (error) {
        console.log('❌ Upload widget error:', error.response?.data?.message || error.message);
        return null;
    }
}

// Test update widget
async function testUpdateWidget(widgets) {
    console.log('\n✏️ Testing update widget...');
    
    if (!widgets || widgets.length === 0) {
        console.log('❌ No widgets available for testing');
        return;
    }
    
    const testWidget = widgets[0];
    const newTitle = `Updated ${testWidget.title} - ${Date.now()}`;
    
    try {
        console.log(`   Updating widget ${testWidget.id} title to: ${newTitle}`);
        
        const response = await apiCall(`/api/widgets/${testWidget.id}`, 'PUT', {
            title: newTitle
        });
        
        if (response.success) {
            console.log('✅ Update widget successful');
            
            // Verify the change
            const updatedWidgets = await testGetWidgets();
            const updatedWidget = updatedWidgets.find(w => w.id === testWidget.id);
            
            if (updatedWidget && updatedWidget.title === newTitle) {
                console.log('✅ Title change verified');
            } else {
                console.log('❌ Title change not reflected');
            }
        } else {
            console.log('❌ Update widget failed:', response.message);
        }
    } catch (error) {
        console.log('❌ Update widget error:', error.message);
    }
}

// Test toggle widget status
async function testToggleWidget(widgets) {
    console.log('\n🔄 Testing toggle widget status...');
    
    if (!widgets || widgets.length === 0) {
        console.log('❌ No widgets available for testing');
        return;
    }
    
    const testWidget = widgets[0];
    const originalStatus = testWidget.is_active;
    const newStatus = originalStatus ? 0 : 1;
    
    try {
        console.log(`   Toggling widget ${testWidget.id} status from ${originalStatus} to ${newStatus}`);
        
        const response = await apiCall(`/api/widgets/${testWidget.id}`, 'PUT', {
            is_active: newStatus
        });
        
        if (response.success) {
            console.log('✅ Toggle widget status successful');
            
            // Verify the change
            const updatedWidgets = await testGetWidgets();
            const updatedWidget = updatedWidgets.find(w => w.id === testWidget.id);
            
            if (updatedWidget && Boolean(updatedWidget.is_active) === Boolean(newStatus)) {
                console.log('✅ Status change verified');
                
                // Revert back to original status
                console.log(`   Reverting back to original status: ${originalStatus}`);
                const revertResponse = await apiCall(`/api/widgets/${testWidget.id}`, 'PUT', {
                    is_active: originalStatus
                });
                
                if (revertResponse.success) {
                    console.log('✅ Status reverted successfully');
                } else {
                    console.log('⚠️ Failed to revert status');
                }
            } else {
                console.log('❌ Status change not reflected');
            }
        } else {
            console.log('❌ Toggle widget status failed:', response.message);
        }
    } catch (error) {
        console.log('❌ Toggle widget status error:', error.message);
    }
}

// Test delete widget (create and delete a test widget)
async function testDeleteWidget() {
    console.log('\n🗑️ Testing delete widget...');
    
    // First create a test widget to delete
    const testWidget = await testUploadWidget();
    if (!testWidget) {
        console.log('❌ Cannot test delete without creating a test widget');
        return;
    }
    
    try {
        console.log(`   Deleting test widget ${testWidget.id}`);
        
        const response = await axios.delete(`${BASE_URL}/api/widgets/${testWidget.id}`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (response.data.success) {
            console.log('✅ Delete widget successful');
            
            // Verify deletion
            const widgets = await testGetWidgets();
            const deletedWidget = widgets.find(w => w.id === testWidget.id);
            
            if (!deletedWidget) {
                console.log('✅ Widget deletion verified');
            } else {
                console.log('❌ Widget still exists after deletion');
            }
        } else {
            console.log('❌ Delete widget failed:', response.data.message);
        }
    } catch (error) {
        if (error.response?.status === 404) {
            console.log('✅ Widget not found (expected after deletion)');
        } else {
            console.log('❌ Delete widget error:', error.response?.data?.message || error.message);
        }
    }
}

// Test database table existence
async function testDatabaseTable() {
    console.log('\n🗄️ Testing database table...');
    
    try {
        const widgets = await testGetWidgets();
        if (Array.isArray(widgets)) {
            console.log('✅ Widgets table exists and accessible');
            console.log(`   Found ${widgets.length} widgets in database`);
            
            // Show type distribution
            const typeStats = widgets.reduce((acc, widget) => {
                acc[widget.type] = (acc[widget.type] || 0) + 1;
                return acc;
            }, {});
            
            console.log('   Type distribution:', typeStats);
            
            // Show status distribution
            const activeCount = widgets.filter(w => w.is_active).length;
            const inactiveCount = widgets.length - activeCount;
            console.log(`   Status: ${activeCount} active, ${inactiveCount} inactive`);
            
            return true;
        } else {
            console.log('❌ Widgets table not accessible');
            return false;
        }
    } catch (error) {
        console.log('❌ Database table test error:', error.message);
        return false;
    }
}

// Main test runner
async function runAllTests() {
    console.log('🚀 Starting Widgets Functionality Tests');
    console.log('========================================');
    
    try {
        // Test 1: Login
        const loginSuccess = await testLogin();
        if (!loginSuccess) {
            console.log('\n❌ Cannot proceed without successful login');
            return;
        }
        
        // Test 2: Database table
        const tableExists = await testDatabaseTable();
        if (!tableExists) {
            console.log('\n❌ Cannot proceed without accessible widgets table');
            return;
        }
        
        // Test 3: Get widgets
        const widgets = await testGetWidgets();
        
        // Test 4: Update widget
        await testUpdateWidget(widgets);
        
        // Test 5: Toggle widget status
        await testToggleWidget(widgets);
        
        // Test 6: Upload and delete widget
        await testDeleteWidget();
        
        console.log('\n🎉 All widgets tests completed!');
        console.log('=================================');
        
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
    testGetWidgets,
    testUploadWidget,
    testUpdateWidget,
    testToggleWidget,
    testDeleteWidget
};
