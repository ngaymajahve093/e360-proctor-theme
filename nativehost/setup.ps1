# Bật cập nhật một chạm: cài bộ khởi chạy nhỏ vào %LOCALAPPDATA%\E360Updater, đăng ký với Chrome/Edge (chỉ tài khoản Windows hiện tại), rồi cập nhật luôn.
# Bộ khởi chạy luôn gọi nativehost\host.ps1 trong thư mục tiện ích, nên các bản sau không cần cài lại.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$hostName = 'com.e360x.updater'
$extId = 'olefalncnnpnmfihkkjihgcppalincbd'
$hd = Join-Path $env:LOCALAPPDATA 'E360Updater'
$launcher = @'
# Bộ khởi chạy cầu nối E360: tìm thư mục cài tiện ích rồi chạy nativehost\host.ps1 trong đó
$ExtId = 'olefalncnnpnmfihkkjihgcppalincbd'
$dir = $null
foreach ($r in @("$env:LOCALAPPDATA\Google\Chrome\User Data", "$env:LOCALAPPDATA\Microsoft\Edge\User Data", "$env:LOCALAPPDATA\Chromium\User Data")) {
  if ($dir -or -not (Test-Path $r)) { continue }
  foreach ($f in (Get-ChildItem -Path $r -Directory -ErrorAction SilentlyContinue)) {
    foreach ($n in @('Secure Preferences', 'Preferences')) {
      $p = Join-Path $f.FullName $n
      if ($dir -or -not (Test-Path $p)) { continue }
      try {
        $raw = Get-Content -Raw -Encoding UTF8 $p
        if ($raw -notmatch $ExtId) { continue }
        $s = ($raw | ConvertFrom-Json).extensions.settings.$ExtId
        if ($s -and $s.path -and (Test-Path (Join-Path $s.path 'nativehost\host.ps1'))) { $dir = [string]$s.path }
      } catch { }
    }
  }
}
if ($dir) { & (Join-Path $dir 'nativehost\host.ps1') @args; exit }
$b = [Text.Encoding]::UTF8.GetBytes('{"ok":false,"error":"Không tìm thấy thư mục cài tiện ích"}')
$o = [Console]::OpenStandardOutput(); $o.Write([BitConverter]::GetBytes([int]$b.Length), 0, 4); $o.Write($b, 0, $b.Length); $o.Flush()
'@
try {
  New-Item -ItemType Directory -Path $hd -Force | Out-Null
  Write-Host 'Đang cài chương trình cập nhật...'
  [IO.File]::WriteAllText((Join-Path $hd 'host.ps1'), $launcher, (New-Object Text.UTF8Encoding $true))
  [IO.File]::WriteAllText((Join-Path $hd 'host.bat'), "@echo off`r`npowershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"%~dp0host.ps1`"`r`n", (New-Object Text.ASCIIEncoding))
  $json = Join-Path $hd ($hostName + '.json')
  $m = [ordered]@{ name = $hostName; description = 'Cap nhat tien ich E360'; path = (Join-Path $hd 'host.bat'); type = 'stdio'; allowed_origins = @("chrome-extension://$extId/") }
  [IO.File]::WriteAllText($json, ($m | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
  foreach ($k in @('HKCU:\Software\Google\Chrome\NativeMessagingHosts', 'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts', 'HKCU:\Software\Chromium\NativeMessagingHosts')) {
    $p = Join-Path $k $hostName; New-Item -Path $p -Force | Out-Null; Set-Item -Path $p -Value $json
  }
  Write-Host 'Đã bật nút "Cập nhật ngay" và "Mở thư mục tiện ích".' -ForegroundColor Green
  Write-Host 'Quay lại trang e360 là dùng được ngay (không cần làm lại bước này cho các bản sau).'
} catch {
  Write-Host ('Lỗi: ' + $_.Exception.Message) -ForegroundColor Red
}
