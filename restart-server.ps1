# PowerShell script to restart the server
Write-Host "Stopping any running Node.js processes on port 5000..." -ForegroundColor Yellow

# Find and stop processes using port 5000
$processes = Get-NetTCPConnection -LocalPort 5000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
if ($processes) {
    foreach ($pid in $processes) {
        Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
        Write-Host "Stopped process $pid" -ForegroundColor Green
    }
}

Start-Sleep -Seconds 2

Write-Host "Starting server..." -ForegroundColor Yellow
cd "c:\Users\pukit\Desktop\Instagram agent"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd 'c:\Users\pukit\Desktop\Instagram agent'; npm run server"

Write-Host "Server restart initiated. Check the new PowerShell window." -ForegroundColor Green

