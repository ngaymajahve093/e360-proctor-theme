# Cầu nối cập nhật cho tiện ích E360 (native messaging host).

# Chrome gọi qua host.bat: nhận/gửi tin nhắn 4 byte độ dài + JSON. Chạy với -Direct để cập nhật ngay trong cửa sổ.

param([switch]$Direct)

$ErrorActionPreference = 'Stop'

$ProgressPreference = 'SilentlyContinue'

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ExtId = 'olefalncnnpnmfihkkjihgcppalincbd'

$Url = 'https://github.com/ngaymajahve093/e360-proctor-theme/releases/latest/download/e360-proctor-theme.zip'



function Get-Ver($dir) { (Get-Content -Raw -Encoding UTF8 (Join-Path $dir 'manifest.json') | ConvertFrom-Json).version }



# Tìm thư mục cài tiện ích: thư mục cha (nếu host nằm trong thư mục tiện ích) + đường dẫn ghi trong cấu hình Chrome/Edge

function Find-ExtDirs {

  $found = New-Object System.Collections.Generic.List[string]

  $par = Split-Path -Parent (Split-Path -Parent $PSCommandPath)

  if (Test-Path (Join-Path $par 'manifest.json')) { $found.Add($par) }

  $roots = @("$env:LOCALAPPDATA\Google\Chrome\User Data", "$env:LOCALAPPDATA\Microsoft\Edge\User Data", "$env:LOCALAPPDATA\Chromium\User Data")

  foreach ($r in $roots) {

    if (-not (Test-Path $r)) { continue }

    foreach ($f in (Get-ChildItem -Path $r -Directory -ErrorAction SilentlyContinue)) {

      foreach ($n in @('Secure Preferences', 'Preferences')) {

        $p = Join-Path $f.FullName $n

        if (-not (Test-Path $p)) { continue }

        try {

          $raw = Get-Content -Raw -Encoding UTF8 $p

          if ($raw -notmatch $ExtId) { continue }

          $j = $raw | ConvertFrom-Json

          $s = $j.extensions.settings.$ExtId

          if ($s -and $s.path -and (Test-Path (Join-Path $s.path 'manifest.json'))) { $found.Add([string]$s.path) }

        } catch { }

      }

    }

  }

  return @($found | Select-Object -Unique)

}



function Update-Ext($ver) {

  $dirs = @(Find-ExtDirs)

  if (-not $dirs.Count) { throw 'Không tìm thấy thư mục cài tiện ích.' }

  $tmp = Join-Path $env:TEMP ('e360x-' + [guid]::NewGuid().ToString('N'))

  New-Item -ItemType Directory -Path $tmp | Out-Null

  try {

    $zip = Join-Path $tmp 'e360.zip'

    # Tải đúng bản theo số phiên bản (link "latest" có thể còn trỏ bản cũ vài phút sau khi phát hành)
    $u = $Url
    if ($ver -and ($ver -match '^[0-9.]+$')) { $u = 'https://github.com/ngaymajahve093/e360-proctor-theme/releases/download/v' + $ver + '/e360-proctor-theme.zip' }
    Invoke-WebRequest -Uri $u -OutFile $zip -UseBasicParsing

    $src = Join-Path $tmp 'x'

    Expand-Archive -Path $zip -DestinationPath $src -Force

    if (-not (Test-Path (Join-Path $src 'manifest.json'))) { throw 'File tải về không đúng (thiếu manifest.json).' }

    $old = Get-Ver $dirs[0]; $new = Get-Ver $src

    foreach ($d in $dirs) { Copy-Item -Path (Join-Path $src '*') -Destination $d -Recurse -Force }

    return @{ ok = $true; from = $old; version = $new; dirs = $dirs }

  } finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }

}



if ($Direct) { return (Update-Ext) }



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
  $obj.hv = 2
  $b = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress))

  $out.Write([BitConverter]::GetBytes([int]$b.Length), 0, 4); $out.Write($b, 0, $b.Length); $out.Flush()

}

$msg = Read-Msg

try {

  if (-not $msg -or $msg.cmd -eq 'ping') { $d = @(Find-ExtDirs); Send-Msg @{ ok = $true; dirs = $d; version = $(if ($d.Count) { Get-Ver $d[0] } else { '' }) } }

  elseif ($msg.cmd -eq 'update') { Send-Msg (Update-Ext ([string]$msg.version)) }
  elseif ($msg.cmd -eq 'open') {
    $d = @(Find-ExtDirs)
    if (-not $d.Count) { Send-Msg @{ ok = $false; error = 'Không tìm thấy thư mục cài tiện ích.' } }
    else { Start-Process -FilePath 'explorer.exe' -ArgumentList ('"' + $d[0] + '"'); Send-Msg @{ ok = $true; dir = $d[0] } }
  }

  else { Send-Msg @{ ok = $false; error = 'Lệnh không hợp lệ' } }

} catch { Send-Msg @{ ok = $false; error = $_.Exception.Message } }

