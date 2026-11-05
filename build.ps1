# 빌드 + 배포용 zip 생성. 실행: powershell -ExecutionPolicy Bypass -File build.ps1
# 결과: bin\ShifteeWidget.exe (실행용), dist\ShifteeWidget-<버전>.zip (배포용, 버전은 Program.cs의 AssemblyVersion)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$wvVersion = '1.0.4258.31'      # nuget Microsoft.Web.WebView2
$wv = "$root\lib\webview2"
$out = "$root\bin"

# WebView2 SDK가 없으면 nuget에서 받아 lib\webview2에 풀어 둠 (저장소에는 안 올림)
if (-not (Test-Path "$wv\lib\net462\Microsoft.Web.WebView2.Core.dll")) {
    New-Item -ItemType Directory -Force $wv | Out-Null
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$wvVersion/microsoft.web.webview2.$wvVersion.nupkg" -OutFile "$wv\pkg.zip" -UseBasicParsing
    Expand-Archive "$wv\pkg.zip" $wv -Force
    Remove-Item "$wv\pkg.zip"
}

# bin에서 실행 중이면 exe가 잠겨서 빌드 실패 → 그것만 종료 (다른 곳에 설치해 쓰는 위젯은 그대로)
Get-Process ShifteeWidget -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$out\*" } | ForEach-Object { $_.Kill(); $_.WaitForExit() }
New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item "$wv\lib\net462\Microsoft.Web.WebView2.Core.dll", "$wv\lib\net462\Microsoft.Web.WebView2.WinForms.dll", "$wv\runtimes\win-x64\native\WebView2Loader.dll", "$root\widget.js" $out

# Windows 기본 .NET Framework 컴파일러 (C# 5 문법까지) → .NET SDK 설치 불필요
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:winexe /platform:x64 `
    /out:"$out\ShifteeWidget.exe" /win32icon:"$root\ShifteeWidget.ico" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Core.dll /r:Microsoft.CSharp.dll `
    /r:"$out\Microsoft.Web.WebView2.Core.dll" /r:"$out\Microsoft.Web.WebView2.WinForms.dll" "$root\Program.cs"
if ($LASTEXITCODE) { throw "build failed" }

# 배포용: dist\ShifteeWidget-<버전>.zip. 안의 폴더 이름은 버전 없이 ShifteeWidget (업데이트해도 시작 프로그램 바로가기 경로가 안 바뀌게)
$v = [version](Get-Item "$out\ShifteeWidget.exe").VersionInfo.FileVersion
$zip = "$root\dist\ShifteeWidget-$($v.Major).$($v.Minor).$($v.Build).zip"
$stage = "$root\dist\ShifteeWidget"
Remove-Item "$root\dist" -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $stage | Out-Null
Copy-Item "$out\*" $stage
Compress-Archive $stage $zip
Remove-Item $stage -Recurse -Force
"OK: $out\ShifteeWidget.exe, $zip"
