param(
    [string] $Tools = "$env:TEMP\sadaqa-android\android-15",
    [string] $Platform = "$env:TEMP\sadaqa-android\android-35\android.jar",
    [string] $Jdk = "$env:TEMP\sadaqa-android\jdk-17.0.21.1+2"
)
$ErrorActionPreference = 'Stop'
$env:JAVA_HOME = $Jdk
$env:Path = "$Jdk\bin;$env:Path"
function Invoke-BuildStep {
    param([string]$File, [string[]]$Parameters)
    & $File @Parameters
    if ($LASTEXITCODE -ne 0) {throw "$File failed with code $LASTEXITCODE"}
}
$project = Split-Path $PSScriptRoot
Set-Location -LiteralPath $project
Invoke-BuildStep 'npm.cmd' @('run','build')
$work = Join-Path $env:TEMP ('sadaqa-build-' + [guid]::NewGuid())
$keys = Join-Path $env:LOCALAPPDATA 'SadaqaTestSigning'
$output = Join-Path $project 'android\out'
foreach($folder in @("$work\res\drawable","$work\classes","$work\dex",$keys,$output)) {
    New-Item -ItemType Directory -Path $folder -Force | Out-Null
}
Copy-Item -LiteralPath 'dist\icon-192.png' -Destination "$work\res\drawable\icon.png"
Copy-Item -LiteralPath 'dist' -Destination "$work\assets" -Recurse
Invoke-BuildStep "$Tools\aapt2.exe" @('compile','--dir',"$work\res",'-o',"$work\resources.zip")
Invoke-BuildStep "$Tools\aapt2.exe" @('link','-o',"$work\base.apk",'-I',$Platform,'--manifest','android\AndroidManifest.xml',"$work\resources.zip")
$sources = (Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.java').FullName
Invoke-BuildStep 'javac.exe' (@('-encoding','UTF-8','-source','8','-target','8','-bootclasspath',"$Platform;$Tools\core-lambda-stubs.jar",'-d',"$work\classes") + $sources)
Invoke-BuildStep 'jar.exe' @('cf',"$work\app.jar",'-C',"$work\classes",'.')
Invoke-BuildStep 'java.exe' @('-cp',"$Tools\lib\d8.jar",'com.android.tools.r8.D8','--min-api','26','--lib',$Platform,'--output',"$work\dex","$work\app.jar")
Invoke-BuildStep 'jar.exe' @('uf0',"$work\base.apk",'-C',"$work\dex",'classes.dex','-C',$work,'assets')
Invoke-BuildStep "$Tools\zipalign.exe" @('-p','4',"$work\base.apk","$work\aligned.apk")
$pass = Join-Path $keys 'test.pass'
$ks = Join-Path $keys 'test.p12'
if (!(Test-Path -LiteralPath $ks)) {
    if (!(Test-Path -LiteralPath $pass)) {
        [IO.File]::WriteAllText($pass,[guid]::NewGuid().ToString('N'))
    }
    Invoke-BuildStep 'keytool.exe' @('-genkeypair','-keystore',$ks,'-alias','test','-storepass:file',$pass,'-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Sadaqa Android Test')
}
$apk = Join-Path $output 'Sadaqa.apk'
Invoke-BuildStep 'java.exe' @('-jar',"$Tools\lib\apksigner.jar",'sign','--ks',$ks,'--ks-pass',"file:$pass",'--out',$apk,"$work\aligned.apk")
Invoke-BuildStep 'java.exe' @('-jar',"$Tools\lib\apksigner.jar",'verify','--verbose',$apk)
Invoke-BuildStep "$Tools\zipalign.exe" @('-c','4',$apk)
Get-Item -LiteralPath $apk | Select-Object FullName,Length
