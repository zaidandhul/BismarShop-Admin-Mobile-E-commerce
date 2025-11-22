// ================================================
// WIDGETS FRONTEND DEBUG SCRIPT
// ================================================
// Add this script to debug widgets display issues

console.log('🔧 Starting Widgets Frontend Debug...');

// Debug function to check all required elements
function debugWidgetsElements() {
    console.log('\n🔍 CHECKING HTML ELEMENTS:');
    
    const requiredElements = [
        'widgets',
        'widgetsGrid', 
        'widgetsTableView',
        'widgetsTableBody',
        'totalWidgetsCount',
        'activeWidgetsCount',
        'bannersCount',
        'promotionsCount',
        'widgetCountBadge',
        'gridViewBtn',
        'tableViewBtn'
    ];
    
    let allFound = true;
    
    requiredElements.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            console.log(`✅ ${id}: Found`);
        } else {
            console.log(`❌ ${id}: MISSING`);
            allFound = false;
        }
    });
    
    return allFound;
}

// Debug function to check JavaScript functions
function debugWidgetsFunctions() {
    console.log('\n🔍 CHECKING JAVASCRIPT FUNCTIONS:');
    
    const requiredFunctions = [
        'loadWidgetsList',
        'renderWidgetsGrid',
        'renderWidgetsTable',
        'switchToGridView',
        'switchToTableView',
        'updateWidgetsStats'
    ];
    
    let allFound = true;
    
    requiredFunctions.forEach(funcName => {
        if (typeof window[funcName] === 'function') {
            console.log(`✅ ${funcName}: Found`);
        } else {
            console.log(`❌ ${funcName}: MISSING`);
            allFound = false;
        }
    });
    
    return allFound;
}

// Debug function to test API call
async function debugWidgetsAPI() {
    console.log('\n🔍 TESTING API CONNECTION:');
    
    try {
        const authToken = localStorage.getItem('token');
        if (!authToken) {
            console.log('❌ No auth token found');
            return false;
        }
        
        console.log('✅ Auth token found');
        
        const response = await fetch('/api/widgets', {
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            }
        });
        
        console.log('📡 API Response status:', response.status);
        
        const data = await response.json();
        console.log('📊 API Response data:', data);
        
        if (data.success && Array.isArray(data.data)) {
            console.log(`✅ API working: ${data.data.length} widgets found`);
            return data.data;
        } else {
            console.log('❌ API error:', data.message);
            return false;
        }
        
    } catch (error) {
        console.log('❌ API call failed:', error);
        return false;
    }
}

// Debug function to check global variables
function debugWidgetsVariables() {
    console.log('\n🔍 CHECKING GLOBAL VARIABLES:');
    
    console.log('allWidgets:', window.allWidgets || 'undefined');
    console.log('filteredWidgets:', window.filteredWidgets || 'undefined');
    console.log('currentView:', window.currentView || 'undefined');
}

// Main debug function
async function runWidgetsDebug() {
    console.log('🚀 WIDGETS DEBUG REPORT');
    console.log('========================');
    
    // Check elements
    const elementsOK = debugWidgetsElements();
    
    // Check functions  
    const functionsOK = debugWidgetsFunctions();
    
    // Check variables
    debugWidgetsVariables();
    
    // Test API
    const apiData = await debugWidgetsAPI();
    
    console.log('\n📊 DEBUG SUMMARY:');
    console.log('==================');
    console.log(`HTML Elements: ${elementsOK ? '✅ OK' : '❌ MISSING'}`);
    console.log(`JS Functions: ${functionsOK ? '✅ OK' : '❌ MISSING'}`);
    console.log(`API Connection: ${apiData ? '✅ OK' : '❌ FAILED'}`);
    
    if (elementsOK && functionsOK && apiData) {
        console.log('\n🎉 ALL CHECKS PASSED - TRYING TO LOAD WIDGETS...');
        
        // Force load widgets
        if (typeof window.loadWidgetsList === 'function') {
            try {
                await window.loadWidgetsList();
                console.log('✅ Widgets loaded successfully');
            } catch (error) {
                console.log('❌ Error loading widgets:', error);
            }
        }
    } else {
        console.log('\n⚠️  SOME CHECKS FAILED - WIDGETS MAY NOT DISPLAY');
        
        if (!elementsOK) {
            console.log('🔧 FIX: Check HTML structure in index.html');
        }
        if (!functionsOK) {
            console.log('🔧 FIX: Check JavaScript functions in script.js');
        }
        if (!apiData) {
            console.log('🔧 FIX: Check API connection and authentication');
        }
    }
}

// Auto-run debug when page loads
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runWidgetsDebug);
} else {
    runWidgetsDebug();
}

// Export for manual use
window.debugWidgets = runWidgetsDebug;
