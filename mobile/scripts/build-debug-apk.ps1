param(
    [string]$ServerUrl = "",
    [switch]$Bundled,
    [switch]$Install,
    [switch]$Launch
)

$ErrorActionPreference = "Stop"

$mobileRoot = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $mobileRoot "android"
$apkPath = Join-Path $androidDir "app\build\outputs\apk\debug\app-debug.apk"

function Resolve-JavaHome {
    if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME "bin\java.exe"))) {
        return $env:JAVA_HOME
    }

    $candidates = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Temurin-21"),
        (Join-Path $env:LOCALAPPDATA "Java\jdk-21"),
        "C:\Program Files\Android\Android Studio\jbr"
    )

    foreach ($base in @("C:\Program Files\Eclipse Adoptium", "C:\Program Files\Java", "C:\Program Files\Microsoft")) {
        if (Test-Path $base) {
            $dirs = Get-ChildItem $base -Directory -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -match 'jdk-?21|temurin-?21|jbr-?21' } |
                Sort-Object Name -Descending
            foreach ($d in $dirs) { $candidates += $d.FullName }
        }
    }

    foreach ($c in $candidates) {
        if (Test-Path (Join-Path $c "bin\java.exe")) {
            return $c
        }
    }
    return $null
}

function Resolve-AndroidSdk {
    foreach ($v in @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT)) {
        if ($v -and (Test-Path $v)) { return $v }
    }
    foreach ($c in @(
        (Join-Path $env:LOCALAPPDATA "Android\Sdk"),
        "C:\Android\Sdk"
    )) {
        if (Test-Path $c) { return $c }
    }
    return $null
}

$javaHome = Resolve-JavaHome
if (-not $javaHome) {
    throw "JDK 21 not found. Set JAVA_HOME or install Eclipse Temurin JDK 21."
}
$env:JAVA_HOME = $javaHome
$env:Path = "$(Join-Path $javaHome 'bin');$env:Path"

$androidSdk = Resolve-AndroidSdk
if (-not $androidSdk) {
    throw "Android SDK not found. Set ANDROID_HOME or install Android SDK under $env:LOCALAPPDATA\Android\Sdk."
}
$env:ANDROID_HOME = $androidSdk
$env:ANDROID_SDK_ROOT = $androidSdk
$platformTools = Join-Path $androidSdk "platform-tools"
if (Test-Path $platformTools) {
    $env:Path = "$platformTools;$env:Path"
}

if ($ServerUrl) {
    $env:CAPACITOR_SERVER_URL = $ServerUrl
}
$effectiveUrl = if ($env:CAPACITOR_SERVER_URL) { $env:CAPACITOR_SERVER_URL } else { "https://turbovice.online" }
if ($Bundled) {
    $env:CAPACITOR_MODE = "bundled"
    $env:MOBILE_API_URL = $effectiveUrl
} else {
    $env:CAPACITOR_MODE = "remote"
}
Write-Host "Build mode: $($env:CAPACITOR_MODE)"
Write-Host "Target server URL: $effectiveUrl"
Write-Host "JAVA_HOME: $env:JAVA_HOME"
Write-Host "ANDROID_HOME: $env:ANDROID_HOME"

Push-Location $mobileRoot
try {
    if ($Bundled) {
        Write-Host "Building local mobile web bundle..."
        & bun (Join-Path (Split-Path -Parent $mobileRoot) "scripts\build-mobile-web.mjs")
        if ($LASTEXITCODE -ne 0) {
            throw "build-mobile-web.mjs failed with exit code $LASTEXITCODE"
        }
    } else {
        $wwwDir = Join-Path $mobileRoot "www"
        if (Test-Path $wwwDir) {
            Remove-Item -Recurse -Force $wwwDir
        }
        New-Item -ItemType Directory -Force -Path $wwwDir | Out-Null
        Set-Content -Path (Join-Path $wwwDir "index.html") -Encoding UTF8 -Value '<!doctype html><html><body style="margin:0;background:#17142b"></body></html>'
    }

    & npx cap sync android
    if ($LASTEXITCODE -ne 0) {
        throw "npx cap sync android failed with exit code $LASTEXITCODE"
    }

    Push-Location $androidDir
    try {
        & .\gradlew.bat assembleDebug
        if ($LASTEXITCODE -ne 0) {
            throw "gradlew assembleDebug failed with exit code $LASTEXITCODE"
        }
    }
    finally {
        Pop-Location
    }
}
finally {
    Pop-Location
}

if (-not (Test-Path $apkPath)) {
    throw "Expected debug APK was not produced at $apkPath"
}

$sizeMb = [math]::Round((Get-Item $apkPath).Length / 1MB, 2)
Write-Host ""
Write-Host "Debug APK ready: $apkPath ($sizeMb MB)"

if ($Install -or $Launch) {
    $adb = Get-Command adb -ErrorAction SilentlyContinue
    if (-not $adb) {
        throw "adb not found on PATH or in $platformTools"
    }
    Write-Host "Checking connected Android devices..."
    & adb devices
    Write-Host "Installing debug APK via adb..."
    & adb install -r $apkPath
    if ($LASTEXITCODE -ne 0) {
        throw "adb install failed with exit code $LASTEXITCODE"
    }
    if ($Launch) {
        & adb shell am start -n online.turbovice.game/.MainActivity
    }
}
