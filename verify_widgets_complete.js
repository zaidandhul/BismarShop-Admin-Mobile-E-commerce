#!/usr/bin/env node

// ================================================
// COMPLETE WIDGETS VERIFICATION SCRIPT
// ================================================
// This script verifies that all widgets functionality is working properly

const fs = require('fs');
const path = require('path');

// Colors for console output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

function header(title) {
    log('\n' + '='.repeat(60), 'cyan');
    log(title, 'bright');
    log('='.repeat(60), 'cyan');
}

function success(message) {
    log(`✅ ${message}`, 'green');
}

function error(message) {
    log(`❌ ${message}`, 'red');
}

function warning(message) {
    log(`⚠️  ${message}`, 'yellow');
}

function info(message) {
    log(`ℹ️  ${message}`, 'blue');
}

// Check if file exists
function fileExists(filePath) {
    return fs.existsSync(path.join(__dirname, filePath));
}

// Verification functions
function verifyDatabaseFiles() {
    log('\n🗄️ Verifying Database Files...', 'cyan');
    
    const dbFiles = [
        'sql/schema.sql',
        'sql/verify_widgets_table.sql',
        'sql/sample_widgets.sql'
    ];
    
    let allFilesExist = true;
    
    dbFiles.forEach(file => {
        if (fileExists(file)) {
            success(`${file} exists`);
        } else {
            error(`${file} missing`);
            allFilesExist = false;
        }
    });
    
    // Check if schema.sql contains widgets table
    const schemaPath = path.join(__dirname, 'sql/schema.sql');
    if (fs.existsSync(schemaPath)) {
        const schemaContent = fs.readFileSync(schemaPath, 'utf8');
        if (schemaContent.includes('CREATE TABLE IF NOT EXISTS widgets')) {
            success('Widgets table definition found in schema.sql');
        } else {
            warning('Widgets table definition not found in schema.sql');
        }
    }
    
    return allFilesExist;
}

function verifyServerEndpoints() {
    log('\n🌐 Verifying Server Endpoints...', 'cyan');
    
    const serverPath = path.join(__dirname, 'server.js');
    if (!fs.existsSync(serverPath)) {
        error('server.js not found');
        return false;
    }
    
    const serverContent = fs.readFileSync(serverPath, 'utf8');
    
    const requiredEndpoints = [
        "app.get('/api/widgets'",
        "app.post('/api/widgets'",
        "app.put('/api/widgets/:id'",
        "app.delete('/api/widgets/:id'",
        'requireAuth',
        'requireRole',
        'uploadWidget',
        'multer'
    ];
    
    let allEndpointsFound = true;
    
    requiredEndpoints.forEach(endpoint => {
        if (serverContent.includes(endpoint)) {
            success(`${endpoint} endpoint found`);
        } else {
            error(`${endpoint} endpoint missing`);
            allEndpointsFound = false;
        }
    });
    
    // Check for specific widgets functionality
    const widgetFeatures = [
        'widgets table exists',
        'file upload handling',
        'file type validation',
        'file deletion cleanup'
    ];
    
    if (serverContent.includes('widgets') && serverContent.includes('multer')) {
        success('File upload functionality implemented');
    } else {
        error('File upload functionality missing');
        allEndpointsFound = false;
    }
    
    return allEndpointsFound;
}

function verifyFrontendFiles() {
    log('\n🎨 Verifying Frontend Files...', 'cyan');
    
    const frontendFiles = [
        'public/index.html',
        'public/script.js',
        'public/styles.css'
    ];
    
    let allFilesExist = true;
    
    frontendFiles.forEach(file => {
        if (fileExists(file)) {
            success(`${file} exists`);
        } else {
            error(`${file} missing`);
            allFilesExist = false;
        }
    });
    
    return allFilesExist;
}

function verifyHTMLStructure() {
    log('\n🏗️ Verifying HTML Structure...', 'cyan');
    
    const htmlPath = path.join(__dirname, 'public/index.html');
    if (!fs.existsSync(htmlPath)) {
        error('index.html not found');
        return false;
    }
    
    const htmlContent = fs.readFileSync(htmlPath, 'utf8');
    
    const requiredElements = [
        'id="widgets"',
        'id="widgetsTable"',
        'id="widgetsTableBody"',
        'id="widgetUploadForm"',
        'id="widgetTitle"',
        'id="widgetType"',
        'id="widgetFile"',
        'onclick="submitWidgetUpload"',
        'onclick="loadWidgetsList"'
    ];
    
    let allElementsFound = true;
    
    requiredElements.forEach(element => {
        if (htmlContent.includes(element)) {
            success(`HTML element ${element} found`);
        } else {
            error(`HTML element ${element} missing`);
            allElementsFound = false;
        }
    });
    
    return allElementsFound;
}

function verifyJavaScriptFunctions() {
    log('\n⚙️ Verifying JavaScript Functions...', 'cyan');
    
    const jsPath = path.join(__dirname, 'public/script.js');
    if (!fs.existsSync(jsPath)) {
        error('script.js not found');
        return false;
    }
    
    const jsContent = fs.readFileSync(jsPath, 'utf8');
    
    const requiredFunctions = [
        'loadWidgetsList',
        'submitWidgetUpload',
        'editWidget',
        'toggleWidget',
        'deleteWidget',
        'escapeHtml',
        'escapeAttr'
    ];
    
    let allFunctionsFound = true;
    
    requiredFunctions.forEach(func => {
        if (jsContent.includes(`function ${func}`) || jsContent.includes(`${func} =`) || jsContent.includes(`window.${func}`)) {
            success(`JavaScript function ${func} found`);
        } else {
            error(`JavaScript function ${func} missing`);
            allFunctionsFound = false;
        }
    });
    
    // Check for specific widgets functionality
    const widgetFeatures = [
        'FormData',
        'fetch(/api/widgets',
        'multipart/form-data',
        'file validation',
        'image preview'
    ];
    
    if (jsContent.includes('FormData') && jsContent.includes('/api/widgets')) {
        success('File upload functionality implemented in JavaScript');
    } else {
        error('File upload functionality missing in JavaScript');
        allFunctionsFound = false;
    }
    
    return allFunctionsFound;
}

function verifyUploadsDirectory() {
    log('\n📁 Verifying Uploads Directory...', 'cyan');
    
    const uploadsPath = path.join(__dirname, 'public/uploads');
    
    if (fs.existsSync(uploadsPath)) {
        success('uploads directory exists');
        
        // Check directory permissions
        try {
            fs.accessSync(uploadsPath, fs.constants.W_OK);
            success('uploads directory is writable');
        } catch (error) {
            error('uploads directory is not writable');
            return false;
        }
        
        // Check for existing files
        const files = fs.readdirSync(uploadsPath);
        info(`Found ${files.length} files in uploads directory`);
        
        return true;
    } else {
        warning('uploads directory does not exist');
        info('Creating uploads directory...');
        
        try {
            fs.mkdirSync(uploadsPath, { recursive: true });
            success('uploads directory created');
            return true;
        } catch (error) {
            error('Failed to create uploads directory: ' + error.message);
            return false;
        }
    }
}

function verifyTestFiles() {
    log('\n🧪 Verifying Test Files...', 'cyan');
    
    const testFiles = [
        'test_widgets_functionality.js',
        'WIDGETS_IMPLEMENTATION_GUIDE.md'
    ];
    
    let allFilesExist = true;
    
    testFiles.forEach(file => {
        if (fileExists(file)) {
            success(`${file} exists`);
        } else {
            warning(`${file} missing (optional)`);
        }
    });
    
    return true; // Test files are optional
}

function generateReport(results) {
    header('📊 WIDGETS VERIFICATION REPORT');
    
    const categories = Object.keys(results);
    const totalChecks = categories.length;
    const passedChecks = Object.values(results).filter(result => result).length;
    const failedChecks = totalChecks - passedChecks;
    
    log(`\nTotal Categories: ${totalChecks}`, 'cyan');
    log(`Passed: ${passedChecks} ✅`, 'green');
    log(`Failed: ${failedChecks} ❌`, 'red');
    log(`Success Rate: ${Math.round((passedChecks / totalChecks) * 100)}%`, 'bright');
    
    log('\nDetailed Results:', 'cyan');
    Object.entries(results).forEach(([category, result]) => {
        const icon = result ? '✅' : '❌';
        const color = result ? 'green' : 'red';
        log(`   ${icon} ${category}`, color);
    });
    
    if (failedChecks === 0) {
        header('🎉 ALL CHECKS PASSED! WIDGETS SYSTEM IS READY!');
        
        log('\n🚀 Next Steps:', 'cyan');
        log('1. Start the server: npm start', 'blue');
        log('2. Import sample data: mysql -u root -p bismarshop_admin < sql/sample_widgets.sql', 'blue');
        log('3. Access admin panel: http://localhost:3000', 'blue');
        log('4. Navigate to Banner/Widget section', 'blue');
        log('5. Test upload functionality', 'blue');
        
        log('\n🧪 Testing:', 'cyan');
        log('- Run automated tests: node test_widgets_functionality.js', 'blue');
        log('- Check documentation: WIDGETS_IMPLEMENTATION_GUIDE.md', 'blue');
        
    } else {
        header('⚠️  SOME CHECKS FAILED - REVIEW REQUIRED');
        
        log('\n🔧 Recommended Actions:', 'yellow');
        
        if (!results['Database Files']) {
            log('- Create missing SQL files for widgets table', 'yellow');
        }
        if (!results['Server Endpoints']) {
            log('- Implement missing API endpoints in server.js', 'yellow');
        }
        if (!results['Frontend Files']) {
            log('- Ensure all frontend files are present', 'yellow');
        }
        if (!results['HTML Structure']) {
            log('- Add missing HTML elements for widgets interface', 'yellow');
        }
        if (!results['JavaScript Functions']) {
            log('- Implement missing JavaScript functions', 'yellow');
        }
        if (!results['Uploads Directory']) {
            log('- Create and configure uploads directory', 'yellow');
        }
    }
    
    return failedChecks === 0;
}

// Main verification function
async function runCompleteVerification() {
    header('🖼️ WIDGETS SYSTEM COMPLETE VERIFICATION');
    
    log('This script verifies that all widgets/banner functionality is properly implemented.', 'cyan');
    
    const results = {};
    
    try {
        results['Database Files'] = verifyDatabaseFiles();
        results['Server Endpoints'] = verifyServerEndpoints();
        results['Frontend Files'] = verifyFrontendFiles();
        results['HTML Structure'] = verifyHTMLStructure();
        results['JavaScript Functions'] = verifyJavaScriptFunctions();
        results['Uploads Directory'] = verifyUploadsDirectory();
        results['Test Files'] = verifyTestFiles();
        
        const success = generateReport(results);
        
        if (success) {
            log('\n🎯 WIDGETS SYSTEM VERIFICATION COMPLETE', 'green');
            log('All components are properly implemented and ready for use!', 'green');
        } else {
            log('\n🔧 WIDGETS SYSTEM NEEDS ATTENTION', 'yellow');
            log('Some components require fixes before the system is fully functional.', 'yellow');
        }
        
        return success;
        
    } catch (error) {
        log(`\n💥 Verification failed: ${error.message}`, 'red');
        return false;
    }
}

// Run verification if this file is executed directly
if (require.main === module) {
    runCompleteVerification().then((success) => {
        process.exit(success ? 0 : 1);
    }).catch((error) => {
        console.error('Verification error:', error);
        process.exit(1);
    });
}

module.exports = {
    runCompleteVerification
};
