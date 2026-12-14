# Bật nút "Cập nhật ngay": cài cầu nối vào %LOCALAPPDATA%\E360Updater, đăng ký với Chrome/Edge (chỉ tài khoản Windows hiện tại), rồi cập nhật luôn.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$hostName = 'com.e360x.updater'
$extId = 'olefalncnnpnmfihkkjihgcppalincbd'
$raw = 'https://raw.githubusercontent.com/ngaymajahve093/e360-proctor-theme/main/nativehost/'
$hd = Join-Path $env:LOCALAPPDATA 'E360Updater'
try {
  New-Item -ItemType Directory -Path $hd -Force | Out-Null
  Write-Host 'Đang cài chương trình cập nhật...'
  foreach ($f in @('host.ps1', 'host.bat')) { Invoke-WebRequest -Uri ($raw + $f) -OutFile (Join-Path $hd $f) -UseBasicParsing }
  $json = Join-Path $hd ($hostName + '.json')
  $m = [ordered]@{ name = $hostName; description = 'Cap nhat tien ich E360'; path = (Join-Path $hd 'host.bat'); type = 'stdio'; allowed_origins = @("chrome-extension://$extId/") }
  [IO.File]::WriteAllText($json, ($m | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
  foreach ($k in @('HKCU:\Software\Google\Chrome\NativeMessagingHosts', 'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts', 'HKCU:\Software\Chromium\NativeMessagingHosts')) {
    $p = Join-Path $k $hostName; New-Item -Path $p -Force | Out-Null; Set-Item -Path $p -Value $json
  }
  Write-Host 'Đã bật nút "Cập nhật ngay".' -ForegroundColor Green
  Write-Host 'Đang tải bản mới nhất...'
  $r = & (Join-Path $hd 'host.ps1') -Direct
  Write-Host ("Xong: tiện ích đang ở bản " + $r.version + " (" + ($r.dirs -join ', ') + ").") -ForegroundColor Green
  Write-Host ''
  Write-Host 'Quay lại trang e360, bấm "Tải lại tiện ích". Từ nay chỉ cần bấm "Cập nhật ngay" trên trang.'
} catch {
  Write-Host ('Lỗi: ' + $_.Exception.Message) -ForegroundColor Red
}
