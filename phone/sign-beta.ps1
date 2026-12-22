param(
    [Parameter(Mandatory)][string]$Apk,
    [Parameter(Mandatory)][string]$Tools
)
$ErrorActionPreference = 'Stop'
$beta = Get-Content "$PSScriptRoot/beta.json" -Raw | ConvertFrom-Json
$package = 'app.vercel.orbitagrifo.mobile.beta'
if ($beta.package -ne $package) { throw 'Identidade do beta incorreta.' }
$badging = & "$Tools/aapt.exe" dump badging $Apk
if ($LASTEXITCODE -or !$badging[0].StartsWith("package: name='$package' versionCode='$($beta.code)' versionName='$($beta.version)'") -or !($badging -match "^launchable-activity: name='app.vercel.orbitagrifo.mobile.Main'")) {
    throw 'Confira a identidade, a versão e a atividade inicial do beta.'
}
$vault = Join-Path $env:LOCALAPPDATA 'OrbitSigning/AndroidBeta'
$key = "$vault/orbit-beta.p12"
$protected = "$vault/password.dpapi"
$pin = "$PSScriptRoot/beta-cert.sha256"
$out = Join-Path (Split-Path $Apk) 'Orbit-Beta.apk'
if (Test-Path $out) { throw 'Já existe um APK nesse destino.' }
try {
    if (!(Test-Path $key)) {
        if ((Test-Path $pin) -or (Test-Path $protected)) { throw 'Restaure a chave de assinatura do Orbit Beta.' }
        $null = New-Item -ItemType Directory -Force -Path $vault
        $user = [Security.Principal.WindowsIdentity]::GetCurrent().User
        $acl = Get-Acl -LiteralPath $vault
        $acl.SetAccessRuleProtection($true, $false)
        $acl.SetAccessRule([Security.AccessControl.FileSystemAccessRule]::new($user,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
        Set-Acl -LiteralPath $vault -AclObject $acl
        $env:ORBIT_BETA_PASS = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
        ConvertTo-SecureString $env:ORBIT_BETA_PASS -AsPlainText -Force | ConvertFrom-SecureString | Set-Content $protected -Encoding ascii
        & keytool.exe -genkeypair -alias orbit-beta -keystore $key -storetype PKCS12 -storepass:env ORBIT_BETA_PASS -keypass:env ORBIT_BETA_PASS -keyalg RSA -keysize 3072 -validity 12000 -dname 'CN=Orbit Beta' -noprompt
        if ($LASTEXITCODE) {throw 'Falha ao criar a assinatura beta.'}
    } else {
        $secret = (Get-Content $protected -Raw).Trim() | ConvertTo-SecureString
        $env:ORBIT_BETA_PASS = [Net.NetworkCredential]::new('', $secret).Password
    }
    $signer = "$Tools/lib/apksigner.jar"
    & java.exe -jar $signer sign --ks $key --ks-key-alias orbit-beta --ks-pass env:ORBIT_BETA_PASS --v4-signing-enabled false --out $out $Apk
    if ($LASTEXITCODE) { throw 'Falha ao assinar.' }
} finally {
    Remove-Item Env:ORBIT_BETA_PASS -ErrorAction SilentlyContinue
}
$report = & java.exe -jar $signer verify --verbose --print-certs $out
if ($LASTEXITCODE -or !(($report -join "`n") -match 'certificate SHA-256 digest: ([0-9A-Fa-f]{64})')) { throw 'Assinatura inválida.' }
$fingerprint = $Matches[1].ToUpperInvariant() -replace '(..)(?!$)','$1:'
if (Test-Path $pin) {
    if ((Get-Content -Raw $pin).Trim() -ne $fingerprint) { throw 'O certificado diverge do beta anterior.' }
} else {
    Set-Content $pin $fingerprint -Encoding ascii
}
& "$Tools/zipalign.exe" -c 4 $out
if ($LASTEXITCODE) { throw 'Alinhamento inválido.' }
$report | Select-String '^Verified using|certificate SHA-256 digest'
Get-FileHash $out -Algorithm SHA256 | Format-List
