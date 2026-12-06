$ErrorActionPreference = 'SilentlyContinue'
$repo = 'C:\Users\Burak\Documents\opendata'
$lockFile = Join-Path $env:TEMP 'metfs_now_sync.lock'
$logFile  = Join-Path $env:TEMP 'metfs_now_sync.log'

# Prevent overlapping runs
if (Test-Path $lockFile) {
    $age = (Get-Date) - (Get-Item $lockFile).LastWriteTime
    if ($age.TotalMinutes -lt 4) { exit 0 }
}
Set-Content -Path $lockFile -Value $PID -Force

try {
    Set-Location $repo
    $py = (Get-Command python -ErrorAction SilentlyContinue).Source
    if (-not $py) { $py = 'python' }

    # Pull any remote changes first (keep our working tree clean)
    git fetch origin main --quiet 2>$null
    git pull --rebase --autostash -X theirs origin main --quiet 2>$null

    # Fetch fresh MGM (81 provinces) + METAR + 12 regional MAX radars
    $out = & $py (Join-Path $repo 'scripts\metnow-sync.py') 2>&1 | Out-String

    git add data/now.json data/radar/ 2>$null
    git diff --staged --quiet
    if ($LASTEXITCODE -ne 0) {
        git commit -m "chore(metnow): canli gozlem ve radar guncellemesi" --quiet 2>$null
        git push origin main --quiet 2>$null
        if ($LASTEXITCODE -ne 0) {
            git pull --rebase --autostash -X ours origin main --quiet 2>$null
            git push origin main --quiet 2>$null
        }
    }
    $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    Add-Content -Path $logFile -Value "[$ts] $($out.Trim())"
} finally {
    Remove-Item $lockFile -Force -ErrorAction SilentlyContinue
}
