param(
    [switch]$Beta,
    [string]$Sdk = $env:ANDROID_WORK,
    [string]$OutputDirectory = "$PSScriptRoot/out"
)
$ErrorActionPreference = "Stop"
if (!$Sdk) { throw "Indique o diretório de ferramentas em ANDROID_WORK ou -Sdk." }
$Sdk = (Resolve-Path -LiteralPath $Sdk).Path
$bt = Join-Path $Sdk "android-15"
$android = Join-Path $Sdk "android-35/android.jar"
function Get-OrbitJar([string]$Name,[string]$Version) {
    $path = Join-Path $Sdk "$Name-$Version.jar"
    if (Test-Path -LiteralPath $path) { return $path }
    return (Resolve-Path -LiteralPath (Join-Path $Sdk "$Name.jar")).Path
}
function Invoke-OrbitBuildTool {
    $file,$arguments = $args
    & $file @arguments
    if ($LASTEXITCODE -ne 0) { throw "$file retornou $LASTEXITCODE" }
}
$http = Get-OrbitJar "okhttp" "3.12.13"
$io = Get-OrbitJar "okio" "1.17.5"
$work = Join-Path $OutputDirectory ("build-" + [guid]::NewGuid().ToString("N"))
$classes = Join-Path $work "classes"
New-Item -ItemType Directory -Path $classes -Force | Out-Null
$work = (Resolve-Path -LiteralPath $work).Path
$cast = [IO.File]::ReadAllText("$PSScriptRoot/../android/Cast.java").Replace("orbitagrifo.cast","orbitagrifo.mobile").Replace("Gere outro código na sala.","Tente compartilhar de novo.").Replace("Para voltar, gere um novo código.","Toque em compartilhar para voltar.")
[IO.File]::WriteAllText("$work/Cast.java",$cast,[Text.UTF8Encoding]::new($false))
$sources = (Get-ChildItem -Path "$PSScriptRoot/*.java" -File).FullName
Invoke-OrbitBuildTool "javac.exe" (@("-encoding","UTF-8","-source","8","-target","8","-bootclasspath","$android;$bt/core-lambda-stubs.jar","-classpath","$http;$io","-d",$classes,"$work/Cast.java")+$sources)
Invoke-OrbitBuildTool "jar.exe" @("cf","$work/classes.jar","-C",$classes,".")
Invoke-OrbitBuildTool "java.exe" @("-cp","$bt/lib/d8.jar","com.android.tools.r8.D8","--min-api","29","--lib",$android,"--output",$work,"$work/classes.jar",$http,$io)
$manifest = "$PSScriptRoot/AndroidManifest.xml"
if ($Beta) {
    $betaInfo = Get-Content "$PSScriptRoot/beta.json" -Raw | ConvertFrom-Json
    $xml = [xml][IO.File]::ReadAllText($manifest)
    $ns = 'http://schemas.android.com/apk/res/android'
    foreach ($component in $xml.SelectNodes('/manifest/application/activity | /manifest/application/service')) {
        $name = $component.GetAttribute('name',$ns)
        if ($name.StartsWith('.')) { $null = $component.SetAttribute('name',$ns,$xml.manifest.package + $name) }
    }
    $xml.manifest.package = $betaInfo.package
    $null = $xml.manifest.SetAttribute('versionCode',$ns,[string]$betaInfo.code)
    $null = $xml.manifest.SetAttribute('versionName',$ns,$betaInfo.version)
    $null = $xml.manifest.application.SetAttribute('label',$ns,'Orbit Beta')
    $manifest = "$work/AndroidManifest.xml"
    $xml.Save($manifest)
}
Invoke-OrbitBuildTool "$bt/aapt.exe" @("package","-f","-M",$manifest,"-S","$PSScriptRoot/res","-A","$PSScriptRoot/assets","-I",$android,"-F","$work/unsigned.apk")
Invoke-OrbitBuildTool "jar.exe" @("uf","$work/unsigned.apk","-C",$work,"classes.dex")
$apk = "$work/Orbit-unsigned.apk"
Invoke-OrbitBuildTool "$bt/zipalign.exe" @("-f","4","$work/unsigned.apk",$apk)
Invoke-OrbitBuildTool "$bt/zipalign.exe" @("-c","4",$apk)
Invoke-OrbitBuildTool "$bt/aapt.exe" @("dump","badging",$apk) | Select-String "^package:|^application-label:|^sdkVersion:|^targetSdkVersion:"
if ($Beta) {
    & "$PSScriptRoot/sign-beta.ps1" -Apk $apk -Tools $bt
} else {
    Write-Output "APK sem assinatura para inspeção em $apk"
}
