#!/usr/bin/env node

// ================================================
// QUICK FIX FOR WIDGETS DISPLAY ISSUE
// ================================================
// This script provides immediate fixes for widgets not showing

console.log('🔧 QUICK FIX: Widgets Display Issue');
console.log('===================================');

// Add this to browser console to force widgets display
const quickFixScript = `
// QUICK FIX: Force widgets to display
console.log('🔧 Applying quick fix for widgets display...');

// 1. Force initialize global variables
window.allWidgets = window.allWidgets || [];
window.filteredWidgets = window.filteredWidgets || [];
window.currentView = window.currentView || 'grid';

// 2. Force load widgets data from API
async function forceLoadWidgets() {
    try {
        console.log('🔄 Force loading widgets...');
        
        const token = localStorage.getItem('token');
        if (!token) {
            console.log('❌ No auth token');
            return;
        }
        
        const response = await fetch('/api/widgets', {
            headers: {
                'Authorization': 'Bearer ' + token,
                'Content-Type': 'application/json'
            }
        });
        
        const data = await response.json();
        console.log('📡 API Response:', data);
        
        if (data.success && data.data) {
            console.log('✅ Got widgets data:', data.data.length, 'items');
            
            // Store data globally
            window.allWidgets = data.data.map(w => ({
                id: w.id || 0,
                title: w.title || 'Untitled Widget',
                type: w.type || 'banner',
                url: w.url || '',
                file_path: w.file_path || '',
                is_active: Boolean(w.is_active),
                created_at: w.created_at || '',
                updated_at: w.updated_at || ''
            }));
            
            window.filteredWidgets = [...window.allWidgets];
            
            // Force render
            forceRenderWidgets();
            
            return true;
        } else {
            console.log('❌ API failed:', data.message);
            return false;
        }
    } catch (error) {
        console.log('❌ Error:', error);
        return false;
    }
}

// 3. Force render widgets in grid
function forceRenderWidgets() {
    console.log('🎨 Force rendering widgets...');
    
    const container = document.getElementById('widgetsGrid');
    if (!container) {
        console.log('❌ Grid container not found');
        return;
    }
    
    if (!window.filteredWidgets || window.filteredWidgets.length === 0) {
        console.log('📝 No widgets to display');
        container.innerHTML = \`
            <div class="col-12 text-center py-5">
                <i class="fas fa-images fa-4x text-muted mb-3"></i>
                <h5 class="text-muted">No Widgets Found</h5>
                <p class="text-muted">Data exists in database but not displaying</p>
                <button class="btn btn-primary" onclick="forceLoadWidgets()">
                    <i class="fas fa-sync-alt me-1"></i>Force Reload
                </button>
            </div>
        \`;
        return;
    }
    
    let html = '';
    window.filteredWidgets.forEach(widget => {
        // Fix image path
        let imageSrc = widget.url || widget.file_path || '';
        if (imageSrc.includes('uploads')) {
            const uploadsIndex = imageSrc.indexOf('uploads');
            imageSrc = '/' + imageSrc.substring(uploadsIndex).replace(/\\\\/g, '/');
        }
        if (imageSrc.includes(' ')) {
            imageSrc = imageSrc.replace(/ /g, '%20');
        }
        if (!imageSrc || imageSrc === '/uploads/') {
            imageSrc = '/uploads/placeholder.svg';
        }
        
        const statusBadge = widget.is_active ? 
            '<span class="badge bg-success">Active</span>' : 
            '<span class="badge bg-secondary">Inactive</span>';
            
        const typeBadge = widget.type === 'banner' ? 
            '<span class="badge bg-primary">Banner</span>' : 
            widget.type === 'widget' ? 
            '<span class="badge bg-info">Widget</span>' : 
            '<span class="badge bg-warning">Promotion</span>';
        
        html += \`
            <div class="col-xl-3 col-lg-4 col-md-6 mb-4">
                <div class="card h-100 shadow-sm widget-card">
                    <div class="position-relative">
                        <img src="\${imageSrc}" class="card-img-top" 
                             alt="\${widget.title}" 
                             style="height: 200px; object-fit: cover; background: #f8f9fa;"
                             onerror="this.src='/uploads/placeholder.svg'">
                        <div class="position-absolute top-0 end-0 p-2">
                            \${statusBadge}
                        </div>
                        <div class="position-absolute top-0 start-0 p-2">
                            \${typeBadge}
                        </div>
                    </div>
                    <div class="card-body">
                        <h6 class="card-title">\${widget.title}</h6>
                        <small class="text-muted">
                            <i class="fas fa-calendar me-1"></i>
                            \${widget.created_at ? new Date(widget.created_at).toLocaleDateString() : '-'}
                        </small>
                        <div class="mt-2">
                            <small class="text-muted">ID: \${widget.id}</small>
                        </div>
                    </div>
                    <div class="card-footer bg-transparent">
                        <div class="btn-group w-100">
                            <button class="btn btn-sm btn-outline-primary" title="Edit">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="btn btn-sm btn-outline-success" title="Toggle">
                                <i class="fas fa-eye"></i>
                            </button>
                            <button class="btn btn-sm btn-outline-danger" title="Delete">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        \`;
    });
    
    container.innerHTML = html;
    console.log('✅ Widgets rendered successfully');
    
    // Update stats
    const totalEl = document.getElementById('totalWidgetsCount');
    const activeEl = document.getElementById('activeWidgetsCount');
    const bannersEl = document.getElementById('bannersCount');
    const promotionsEl = document.getElementById('promotionsCount');
    
    if (totalEl) totalEl.textContent = window.allWidgets.length;
    if (activeEl) activeEl.textContent = window.allWidgets.filter(w => w.is_active).length;
    if (bannersEl) bannersEl.textContent = window.allWidgets.filter(w => w.type === 'banner').length;
    if (promotionsEl) promotionsEl.textContent = window.allWidgets.filter(w => w.type === 'promotion').length;
}

// 4. Make functions globally available
window.forceLoadWidgets = forceLoadWidgets;
window.forceRenderWidgets = forceRenderWidgets;

// 5. Auto-run fix
console.log('🚀 Running automatic fix...');
forceLoadWidgets().then(success => {
    if (success) {
        console.log('🎉 WIDGETS SHOULD NOW BE VISIBLE!');
    } else {
        console.log('❌ Fix failed, check API connection');
    }
});

console.log('✅ Quick fix applied!');
console.log('📝 Manual commands available:');
console.log('   - forceLoadWidgets()');
console.log('   - forceRenderWidgets()');
`;

console.log('\n🔧 BROWSER CONSOLE COMMANDS:');
console.log('============================');
console.log('Copy and paste this into your browser console:');
console.log('\n' + quickFixScript);

console.log('\n📋 STEP-BY-STEP FIX:');
console.log('====================');
console.log('1. Open browser and go to admin panel');
console.log('2. Open Developer Tools (F12)');
console.log('3. Go to Console tab');
console.log('4. Copy and paste the script above');
console.log('5. Press Enter to run');
console.log('6. Navigate to Banner/Widget section');
console.log('7. Widgets should now display');

console.log('\n🔍 DEBUGGING COMMANDS:');
console.log('======================');
console.log('If widgets still don\'t show, run these in console:');
console.log('- console.log(document.getElementById("widgetsGrid"))');
console.log('- console.log(window.allWidgets)');
console.log('- console.log(typeof window.loadWidgetsList)');
console.log('- forceLoadWidgets()');

// Save script to file for easy access
const fs = require('fs');
const path = require('path');

const scriptPath = path.join(__dirname, 'public', 'force_widgets_fix.js');
fs.writeFileSync(scriptPath, quickFixScript);

console.log('\n💾 Script saved to: public/force_widgets_fix.js');
console.log('You can also include this file in your HTML for automatic fix');

console.log('\n🎯 EXPECTED RESULT:');
console.log('==================');
console.log('After running the fix:');
console.log('✅ Widgets grid should display with cards');
console.log('✅ Statistics should show correct numbers');
console.log('✅ Images should load (or show placeholder)');
console.log('✅ Badges should show status and type');

module.exports = { quickFixScript };
