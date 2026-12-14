# 1) Bật nút "Cập nhật ngay" cho máy này (đăng ký chương trình cầu nối với Chrome/Edge, chỉ trong tài khoản Windows hiện tại)
# 2) Tải bản mới nhất của tiện ích từ GitHub và chép đè vào thư mục này
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$url = 'https://github.com/ngaymajahve093/e360-proctor-theme/releases/latest/download/e360-proctor-theme.zip'
$hostName = 'com.e360x.updater'
$extId = 'olefalncnnpnmfihkkjihgcppalincbd'

function Register-Host {
  $hd = Join-Path $dir 'nativehost'
  if (-not (Test-Path (Join-Path $hd 'host.bat'))) { return $false }
  $json = Join-Path $hd ($hostName + '.json')
  $m = [ordered]@{ name = $hostName; description = 'Cap nhat tien ich E360'; path = (Join-Path $hd 'host.bat'); type = 'stdio'; allowed_origins = @("chrome-extension://$extId/") }
  [IO.File]::WriteAllText($json, ($m | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
  foreach ($k in @('HKCU:\Software\Google\Chrome\NativeMessagingHosts', 'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts', 'HKCU:\Software\Chromium\NativeMessagingHosts')) {
    $p = Join-Path $k $hostName
    New-Item -Path $p -Force | Out-Null
    Set-Item -Path $p -Value $json
  }
  return $true
}

$tmp = Join-Path $env:TEMP ('e360x-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  $cur = (Get-Content -Raw -Encoding UTF8 (Join-Path $dir 'manifest.json') | ConvertFrom-Json).version
  Write-Host "Bản đang dùng: $cur"
  Write-Host 'Đang tải bản mới nhất từ GitHub...'
  $zip = Join-Path $tmp 'e360.zip'
  Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath (Join-Path $tmp 'x') -Force
  $src = Join-Path $tmp 'x'
  if (-not (Test-Path (Join-Path $src 'manifest.json'))) { throw 'File tải về không đúng (thiếu manifest.json).' }
  $new = (Get-Content -Raw -Encoding UTF8 (Join-Path $src 'manifest.json') | ConvertFrom-Json).version
  Copy-Item -Path (Join-Path $src '*') -Destination $dir -Recurse -Force
  Write-Host ''
  Write-Host "Xong: đã cập nhật lên bản $new." -ForegroundColor Green
} catch {
  Write-Host ''
  Write-Host ('Lỗi khi tải bản mới: ' + $_.Exception.Message) -ForegroundColor Red
  Write-Host 'Bạn có thể tự tải file zip tại: ' $url
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
try {
  if (Register-Host) { Write-Host 'Đã bật nút "Cập nhật ngay" cho máy này (từ nay chỉ cần bấm nút trên trang e360).' -ForegroundColor Green }
} catch { Write-Host ('Không bật được nút Cập nhật ngay: ' + $_.Exception.Message) -ForegroundColor Yellow }
Write-Host 'Quay lại trang e360, bấm "Tải lại tiện ích" (hoặc vào chrome://extensions bấm nút tải lại), rồi F5.'
