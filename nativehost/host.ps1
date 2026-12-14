# Cầu nối (native messaging host) cho nút "Cập nhật ngay": tải bản mới nhất từ GitHub và chép đè vào thư mục tiện ích.
# Chrome gửi/nhận tin nhắn qua stdin/stdout: 4 byte độ dài + JSON (UTF-8). Không được in gì khác ra stdout.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ext = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$url = 'https://github.com/ngaymajahve093/e360-proctor-theme/releases/latest/download/e360-proctor-theme.zip'
$in = [Console]::OpenStandardInput()
$out = [Console]::OpenStandardOutput()

function Read-Msg {
  $lb = New-Object byte[] 4; $n = 0
  while ($n -lt 4) { $r = $in.Read($lb, $n, 4 - $n); if ($r -le 0) { return $null }; $n += $r }
  $len = [BitConverter]::ToInt32($lb, 0)
  $buf = New-Object byte[] $len; $n = 0
  while ($n -lt $len) { $r = $in.Read($buf, $n, $len - $n); if ($r -le 0) { break }; $n += $r }
  return ([Text.Encoding]::UTF8.GetString($buf, 0, $n) | ConvertFrom-Json)
}
function Send-Msg($obj) {
  $b = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress))
  $out.Write([BitConverter]::GetBytes([int]$b.Length), 0, 4); $out.Write($b, 0, $b.Length); $out.Flush()
}
function Get-Ver($dir) { (Get-Content -Raw -Encoding UTF8 (Join-Path $dir 'manifest.json') | ConvertFrom-Json).version }

$msg = Read-Msg
try {
  if (-not $msg -or $msg.cmd -eq 'ping') { Send-Msg @{ ok = $true; version = (Get-Ver $ext) }; exit 0 }
  if ($msg.cmd -ne 'update') { Send-Msg @{ ok = $false; error = 'Lệnh không hợp lệ' }; exit 0 }
  $tmp = Join-Path $env:TEMP ('e360x-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    $zip = Join-Path $tmp 'e360.zip'
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
    $src = Join-Path $tmp 'x'
    Expand-Archive -Path $zip -DestinationPath $src -Force
    if (-not (Test-Path (Join-Path $src 'manifest.json'))) { throw 'File tải về không đúng (thiếu manifest.json).' }
    $old = Get-Ver $ext; $new = Get-Ver $src
    Copy-Item -Path (Join-Path $src '*') -Destination $ext -Recurse -Force
    Send-Msg @{ ok = $true; from = $old; version = $new }
  } finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
} catch {
  Send-Msg @{ ok = $false; error = $_.Exception.Message }
}
