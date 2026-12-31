param(
    [string]$ServerUrl = "https://turbovice.online",
    [switch]$Remote
)

$ErrorActionPreference = "Stop"

$mobileRoot = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $mobileRoot "android"
$propsPath = Join-Path $androidDir "keystore.properties"
$aabPath = Join-Path $androidDir "app\build\outputs\bundle\release\app-release.aab"

if (-not (Test-Path $propsPath)) {
    throw "Missing $propsPath. Run 'npm run keystore:init' inside mobile/ first to generate your Play Store upload keystore."
}

$javaHome = if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME "bin\java.exe"))) {
    $env:JAVA_HOME
} else {
    Join-Path $env:LOCALAPPDATA "Programs\Temurin-21"
}
if (-not (Test-Path (Join-Path $javaHome "bin\java.exe"))) {
    throw "JDK 21 not found. Set JAVA_HOME."
}
$env:JAVA_HOME = $javaHome
$env:Path = "$(Join-Path $javaHome 'bin');$env:Path"

$androidSdk = if ($env:ANDROID_HOME -and (Test-Path $env:ANDROID_HOME)) {
    $env:ANDROID_HOME
} else {
    Join-Path $env:LOCALAPPDATA "Android\Sdk"
}
if (-not (Test-Path $androidSdk)) {
    throw "Android SDK not found. Set ANDROID_HOME."
}
$env:ANDROID_HOME = $androidSdk
$env:ANDROID_SDK_ROOT = $androidSdk

$env:CAPACITOR_SERVER_URL = $ServerUrl
$env:MOBILE_API_URL = $ServerUrl
$env:CAPACITOR_MODE = if ($Remote) { "remote" } else { "bundled" }

$gradleFile = Join-Path $androidDir "app\build.gradle"
if (-not $env:MOBILE_APP_VERSION -and (Test-Path $gradleFile)) {
    $gradleText = Get-Content $gradleFile -Raw
    if ($gradleText -match 'versionName\s+"([^"]+)"') {
        $env:MOBILE_APP_VERSION = $Matches[1]
    }
}

Write-Host "Release build mode: $($env:CAPACITOR_MODE)"
Write-Host "Target API URL: $ServerUrl"
if ($env:MOBILE_APP_VERSION) { Write-Host "App versionName: $($env:MOBILE_APP_VERSION)" }

Push-Location $mobileRoot
try {
    if (-not $Remote) {
        & bun (Join-Path (Split-Path -Parent $mobileRoot) "scripts\build-mobile-web.mjs")
        if ($LASTEXITCODE -ne 0) { throw "build-mobile-web.mjs failed" }
    } else {
        $wwwDir = Join-Path $mobileRoot "www"
        if (Test-Path $wwwDir) { Remove-Item -Recurse -Force $wwwDir }
        New-Item -ItemType Directory -Force -Path $wwwDir | Out-Null
        Set-Content -Path (Join-Path $wwwDir "index.html") -Encoding UTF8 -Value '<!doctype html><html><body style="margin:0;background:#17142b"></body></html>'
    }

    & npx cap sync android
    if ($LASTEXITCODE -ne 0) { throw "npx cap sync android failed" }

    Push-Location $androidDir
    try {
        & .\gradlew.bat bundleRelease
        if ($LASTEXITCODE -ne 0) { throw "gradlew bundleRelease failed" }
    }
    finally {
        Pop-Location
    }
}
finally {
    Pop-Location
}

if (-not (Test-Path $aabPath)) {
    throw "Expected release AAB not found at $aabPath"
}

$sizeMb = [math]::Round((Get-Item $aabPath).Length / 1MB, 2)
Write-Host ""
Write-Host "Signed Play Store AAB ready: $aabPath ($sizeMb MB)"
