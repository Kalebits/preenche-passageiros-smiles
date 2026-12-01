# Instala a extensao Preenche Passageiros com atualizacao automatica (uma vez por computador, sem administrador).
# Uso (PowerShell): irm https://preenche-passageiros-atualizacao.kalepbaptista.workers.dev/instalar.ps1 | iex
$ErrorActionPreference = "Stop"
$Url = "https://preenche-passageiros-atualizacao.kalepbaptista.workers.dev"
$base = "$env:LOCALAPPDATA\PreenchePassageiros"
$pasta = "$base\extensao"
New-Item -ItemType Directory -Force $base | Out-Null
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Invoke-WebRequest "$Url/atualizar.ps1" -OutFile "$base\atualizar.ps1" -UseBasicParsing
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$base\atualizar.ps1"
if (-not (Test-Path "$pasta\manifest.json")) { throw "Nao consegui baixar a extensao. Veja $base\atualizador.log" }

$acao = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$base\atualizar.ps1`""
$aCada30 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 30)
$aoEntrar = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
Register-ScheduledTask -TaskName "Preenche Passageiros - atualizar" -Action $acao -Trigger @($aCada30, $aoEntrar) -Settings $config -Force | Out-Null

$versao = (Get-Content "$pasta\manifest.json" -Raw | ConvertFrom-Json).version
Write-Host ""
Write-Host "Pronto: Preenche Passageiros $versao instalada em $pasta" -ForegroundColor Green
Write-Host "Ela se atualiza sozinha a cada 30 minutos. Falta UM passo (so desta vez):"
Write-Host "  1. Abra chrome://extensions e ligue o 'Modo do desenvolvedor'."
Write-Host "  2. Se ja tiver uma Preenche Passageiros antiga, clique em Remover nela."
Write-Host "  3. Clique em 'Carregar sem compactacao' e escolha a pasta: $pasta"
Set-Clipboard -Value $pasta
Write-Host "(o caminho da pasta ja esta copiado: e so colar)"
