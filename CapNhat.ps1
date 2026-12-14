# Tải bản mới nhất của tiện ích từ GitHub và chép đè vào thư mục này
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$url = 'https://github.com/ngaymajahve093/e360-proctor-theme/releases/latest/download/e360-proctor-theme.zip'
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
  Write-Host 'Quay lại trang e360, bấm nút "Tải lại tiện ích" (hoặc vào chrome://extensions bấm nút tải lại), rồi F5.'
} catch {
  Write-Host ''
  Write-Host ('Lỗi: ' + $_.Exception.Message) -ForegroundColor Red
  Write-Host 'Bạn có thể tự tải file zip tại: ' $url
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
