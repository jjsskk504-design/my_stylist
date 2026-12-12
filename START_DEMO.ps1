# VIFIT 시연용 공개 실행 (무료: Cloudflare 임시 터널)
# 한 번에: 1) 이 포트의 예전 서버·터널 정리  2) cloudflared 임시 터널(trycloudflare) 켜고 주소 받기
#          3) server.py를 공개 시연 모드(VIFIT_DEMO_HOST=터널 주소)로 켜기  4) 주소 출력
# 실행: PowerShell에서  powershell -ExecutionPolicy Bypass -File .\START_DEMO.ps1
# 고정 링크(https://<프로젝트>.pages.dev)까지 갱신: 위 명령 뒤에 -Pages  (처음 한 번 npx -y wrangler@4 login 필요)
# 끄기: 다시 실행하면 예전 것을 정리하고 새로 켜요. 그냥 끄려면 출력된 Stop-Process 명령을 쓰세요.
param([int]$Port = 8770, [switch]$Pages, [string]$Project = 'vifit-demo')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$cf = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cf) { $cf = 'C:\Program Files (x86)\cloudflared\cloudflared.exe' }
if (-not (Test-Path $cf)) { throw "cloudflared를 찾지 못했어요: $cf" }

# 1) 이 포트를 쓰는 예전 터널과 서버(여러 개일 수 있어요)를 모두 정리
Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | Where-Object { $_.CommandLine -match ":$Port(\D|$)" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Start-Sleep 1

# 2) 터널: 화면에 뜨던 출력(stderr)을 파일로 받아 주소를 찾고, 실패하면 그 원문을 보여줘요
$logs = Join-Path $PSScriptRoot 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null
$tlog = Join-Path $logs 'demo_tunnel.log'
Remove-Item $tlog, "$tlog.out" -ErrorAction SilentlyContinue
$tunnel = Start-Process $cf -ArgumentList @('tunnel', '--url', "http://127.0.0.1:$Port", '--no-autoupdate') -WindowStyle Hidden -PassThru -RedirectStandardError $tlog -RedirectStandardOutput "$tlog.out"
$url = $null
for ($i = 0; $i -lt 60 -and -not $url -and -not $tunnel.HasExited; $i++) {
  Start-Sleep 1
  $m = Select-String -Path $tlog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($m) { $url = $m.Matches[0].Value }
}
if (-not $url) {
  Write-Host "`n--- cloudflared 원본 출력 ($tlog) ---" -ForegroundColor Yellow
  Get-Content $tlog, "$tlog.out" -Tail 40 -ErrorAction SilentlyContinue
  if (-not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force }
  throw '터널 주소를 받지 못했어요. 위 cloudflared 출력을 확인해 주세요.'
}
$tunnelHost = ([uri]$url).Host

# 3) 서버: 공개 시연 모드(이 터널 주소만 허용, 비로그인 AI 요청 401, 보안 쿠키)
$env:PORT = "$Port"; $env:VIFIT_DEMO_HOST = $tunnelHost; $env:APP_URL = $url; $env:COOKIE_SECURE = '1'; $env:PYTHONIOENCODING = 'utf-8'
$slog = Join-Path $logs 'demo_server.log'
$server = Start-Process py -ArgumentList '-u', 'server.py' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput "$slog.out" -RedirectStandardError $slog
$ok = $false
for ($i = 0; $i -lt 20 -and -not $ok; $i++) {
  Start-Sleep 1
  try { $ok = (Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$Port/" -TimeoutSec 3).StatusCode -eq 200 } catch {}
}
if (-not $ok) {
  Write-Host "`n--- 서버 출력 ($slog) ---" -ForegroundColor Yellow
  Get-Content "$slog.out", $slog -Tail 30 -ErrorAction SilentlyContinue
  throw '서버가 응답하지 않아요. 위 출력을 확인해 주세요.'
}

# 공개 주소가 실제로 열리는지 확인(새 주소는 DNS 전파에 몇 초 걸려요)
$public = $false
for ($i = 0; $i -lt 20 -and -not $public; $i++) {
  try { $public = (Invoke-WebRequest -UseBasicParsing $url -TimeoutSec 5).StatusCode -eq 200 } catch { Start-Sleep 2 }
}

# 4) (선택) 고정 링크 → 이번 터널 주소로 이동
if ($Pages) {
  $dir = Join-Path $env:TEMP 'vifit_redirect'
  New-Item -ItemType Directory -Force $dir | Out-Null
  [IO.File]::WriteAllText((Join-Path $dir '_redirects'), "/* $url/:splat 302`n")  # BOM 없이(첫 줄이 깨지지 않게)
  [IO.File]::WriteAllText((Join-Path $dir 'index.html'), "<!doctype html><meta charset=utf-8><meta http-equiv=refresh content=""0;url=$url""><title>VIFIT</title><a href=""$url"">VIFIT로 이동</a>")
  npx -y wrangler@4 pages deploy $dir --project-name $Project --branch main --commit-dirty=true
  if ($LASTEXITCODE) { Write-Warning '고정 링크 갱신 실패: 아래 터널 주소를 쓰세요.' }
  else { Write-Host "고정 링크 : https://$Project.pages.dev" }
}

Write-Host ''
Write-Host "시연 주소 : $url" -ForegroundColor Green
if (-not $public) { Write-Warning '공개 주소가 아직 응답하지 않아요. 30초쯤 뒤 브라우저로 열어 보세요.' }
Write-Host "로그     : $slog , $tlog"
$spid = (Get-NetTCPConnection -State Listen -LocalPort $Port | Select-Object -First 1).OwningProcess
Write-Host "끄기     : Stop-Process -Id $spid,$($tunnel.Id)"
Write-Host '이 PC를 켜 둔 채(절전 끔) 시연하세요. 창은 숨겨져 있어서 닫을 필요가 없어요.'
