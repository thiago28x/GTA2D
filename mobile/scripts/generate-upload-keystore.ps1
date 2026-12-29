param(
    [string]$KeyAlias = "turbovice-upload",
    [string]$DName = "CN=Turbo Vice, OU=Games, O=Turbo Vice, L=Sao Paulo, ST=SP, C=BR"
)

$ErrorActionPreference = "Stop"

$mobileRoot = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $mobileRoot "android"
$keystorePath = Join-Path $androidDir "upload-keystore.jks"
$propsPath = Join-Path $androidDir "keystore.properties"

if (Test-Path $keystorePath) {
    throw "Keystore already exists at $keystorePath. Back it up before replacing."
}

$javaHome = if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME "bin\keytool.exe"))) {
    $env:JAVA_HOME
} else {
    Join-Path $env:LOCALAPPDATA "Programs\Temurin-21"
}
$keytool = Join-Path $javaHome "bin\keytool.exe"
if (-not (Test-Path $keytool)) {
    throw "keytool.exe not found. Set JAVA_HOME to JDK 21."
}

# Generate a strong random password (32 url-safe chars) so it isn't hardcoded.
$bytes = New-Object byte[] 24
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$password = [Convert]::ToBase64String($bytes).Replace("+", "A").Replace("/", "B").Replace("=", "")

& $keytool -genkeypair `
    -v `
    -keystore $keystorePath `
    -storetype PKCS12 `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -alias $KeyAlias `
    -storepass $password `
    -keypass $password `
    -dname $DName

if ($LASTEXITCODE -ne 0) {
    throw "keytool failed with exit code $LASTEXITCODE"
}

$escapedStorePath = $keystorePath.Replace("\", "/")
@"
storeFile=$escapedStorePath
storePassword=$password
keyAlias=$KeyAlias
keyPassword=$password
"@ | Set-Content -Path $propsPath -Encoding ASCII

Write-Host ""
Write-Host "Created Play App Signing upload keystore:"
Write-Host "  Keystore:   $keystorePath"
Write-Host "  Properties: $propsPath"
Write-Host "IMPORTANT: Both files are gitignored. Back them up securely outside git!"
