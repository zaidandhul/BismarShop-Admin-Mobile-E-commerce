param(
  [string]$DeviceId = "2d186524",
  [string]$PcIp = "192.168.23.80",
  [string]$ApiPort = "3000"
)

$ErrorActionPreference = "Stop"

$Root = "$PSScriptRoot"
$AppDir = Join-Path $Root "BismarShop"
$PackageOld = "com.example.bismarshop"
$PackageNew = "com.example.bismarshop_v2"
$ApiBaseUrl = "http://$PcIp:$ApiPort"

Write-Host ""; Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Rebuild + Install to Device" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "DeviceId     : $DeviceId" -ForegroundColor Yellow
Write-Host "API_BASE_URL : $ApiBaseUrl" -ForegroundColor Yellow
Write-Host "Project Dir  : $AppDir" -ForegroundColor Yellow
Write-Host "" 

if (-not (Test-Path $AppDir)) { throw "BismarShop folder not found: $AppDir" }

# 1) Verify backend connectivity quickly
try {
  $url = "$ApiBaseUrl/api/public/products"
  Write-Host "Checking backend: $url" -ForegroundColor DarkGray
  $resp = Invoke-WebRequest -Uri $url -TimeoutSec 4
  if ($resp.StatusCode -eq 200) { Write-Host "✅ Backend OK" -ForegroundColor Green }
} catch { Write-Host "⚠️  Backend check failed (will continue): $($_.Exception.Message)" -ForegroundColor Yellow }

# 2) Stop Gradle daemon
Push-Location $AppDir
try { ./gradlew --stop | Out-Null } catch {}
Pop-Location

# 3) Purge local caches/builds (project scope)
Write-Host "Purging Flutter/Gradle project caches..." -ForegroundColor Yellow
Push-Location $AppDir
flutter clean
try { ./gradlew clean } catch {}
Pop-Location

# 4) Delete project build folders
$pathsToDelete = @(
  (Join-Path $AppDir ".dart_tool"),
  (Join-Path $AppDir "build"),
  (Join-Path $AppDir ".gradle"),
  (Join-Path $AppDir "android\.gradle"),
  (Join-Path $AppDir "android\app\build")
)
foreach ($p in $pathsToDelete) {
  if (Test-Path $p) {
    Write-Host "Removing $p" -ForegroundColor DarkYellow
    try { Remove-Item -Recurse -Force $p } catch {}
  }
}

# 5) Uninstall any previous app IDs from device
Write-Host "Uninstalling previous app IDs from device..." -ForegroundColor Yellow
try { adb -s $DeviceId uninstall $PackageOld | Out-Null } catch {}
try { adb -s $DeviceId uninstall $PackageNew | Out-Null } catch {}

# 6) Fetch deps fresh
Push-Location $AppDir
flutter pub get

# 7) Build fresh debug APK embedding API_BASE_URL
Write-Host "Building fresh APK (debug)..." -ForegroundColor Yellow
flutter build apk --debug --dart-define=API_BASE_URL=$ApiBaseUrl

# 8) Install APK to device
$apkPath = Join-Path $AppDir "build\app\outputs\flutter-apk\app-debug.apk"
if (-not (Test-Path $apkPath)) { throw "APK not found at $apkPath" }
Write-Host "Installing APK to device..." -ForegroundColor Yellow
adb -s $DeviceId install -r "$apkPath"

# 9) Launch via Flutter with same define to ensure runtime value matches
Write-Host "Launching app..." -ForegroundColor Yellow
flutter run -d $DeviceId --use-application-binary="$apkPath" --dart-define=API_BASE_URL=$ApiBaseUrl
Pop-Location

Write-Host ""; Write-Host "========================================" -ForegroundColor Green
Write-Host "Done. App installed and launched on device." -ForegroundColor Green
Write-Host "If UI still differs from Chrome, take a screenshot and run .\\debug_device_connection.ps1 again." -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
