# Atualizador da extensao Preenche Passageiros (roda INVISIVEL pela tarefa agendada, a cada 30 min e ao entrar no Windows).
# Baixa versao.json do servidor; se a versao for outra, baixa o ZIP, confere o SHA-256 e troca os arquivos da pasta
# da extensao (manifest.json por ultimo). A extensao percebe e se recarrega sozinha. Nao precisa de administrador.
# Tambem mantem a si mesmo atualizado e a tarefa agendada no modo sem janela (conhost --headless).
# -Registrar: so (re)cria a tarefa agendada (usado pelo instalador).
param(
  [string]$Url = "https://preenche-passageiros-atualizacao.kalepbaptista.workers.dev",
  [string]$Pasta = "$env:LOCALAPPDATA\PreenchePassageiros\extensao",
  [switch]$Registrar
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$base = Split-Path $Pasta
New-Item -ItemType Directory -Force $base | Out-Null
$log = Join-Path $base "atualizador.log"
$eu = Join-Path $base "atualizar.ps1"
$NOME_TAREFA = "Preenche Passageiros - atualizar"
function Anotar($t) {
  Add-Content -Path $log -Value "$(Get-Date -Format s)  $t" -Encoding UTF8
  if ((Get-Item $log).Length -gt 100KB) { Get-Content $log -Tail 200 | Set-Content $log -Encoding UTF8 }
}

# Tarefa agendada sem janela: conhost --headless (Windows 10 1903+); em Windows mais antigo, o modo escondido comum.
function Registrar-Tarefa {
  $ps = "-NoProfile -ExecutionPolicy Bypass -File `"$eu`""
  $semJanela = [Environment]::OSVersion.Version.Build -ge 18362 -and (Test-Path "$env:windir\System32\conhost.exe")
  $acao = if ($semJanela) { New-ScheduledTaskAction -Execute "$env:windir\System32\conhost.exe" -Argument "--headless powershell.exe $ps" }
          else { New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-WindowStyle Hidden $ps" }
  $aCada30 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 30)
  $aoEntrar = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
  $config = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
  Register-ScheduledTask -TaskName $NOME_TAREFA -Action $acao -Trigger @($aCada30, $aoEntrar) -Settings $config -Force | Out-Null
}
if ($Registrar) { Registrar-Tarefa; exit 0 }

$tmp = $null
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  # Tarefa antiga (com janela piscando)? Passa para o modo sem janela.
  # So quando roda da pasta instalada de verdade (um teste em outra pasta nunca mexe na tarefa nem em si mesmo).
  $instalado = $PSCommandPath -eq $eu
  $tarefa = if ($instalado) { Get-ScheduledTask -TaskName $NOME_TAREFA -ErrorAction SilentlyContinue }
  if ($tarefa -and $tarefa.Actions[0].Execute -notlike "*conhost.exe") { Registrar-Tarefa; Anotar "tarefa passou para o modo sem janela" }

  $info = Invoke-RestMethod "$Url/versao.json?t=$(Get-Date -UFormat %s)" -TimeoutSec 30
  # O proprio atualizador: se o do servidor for diferente, troca (vale a partir da proxima vez).
  if ($instalado -and $info.atualizador_sha256 -and ((Get-FileHash $eu -Algorithm SHA256).Hash.ToLower() -ne $info.atualizador_sha256.ToLower())) {
    $novoEu = Join-Path $base "atualizar.novo.ps1"
    Invoke-WebRequest "$Url/atualizar.ps1" -OutFile $novoEu -TimeoutSec 60 -UseBasicParsing
    if ((Get-FileHash $novoEu -Algorithm SHA256).Hash.ToLower() -eq $info.atualizador_sha256.ToLower()) { Move-Item $novoEu $eu -Force; Anotar "atualizador atualizado" }
    else { Remove-Item $novoEu -Force }
  }

  $local = ""
  if (Test-Path "$Pasta\manifest.json") { $local = (Get-Content "$Pasta\manifest.json" -Raw | ConvertFrom-Json).version }
  if ($local -eq $info.versao) { exit 0 }
  $tmp = Join-Path $env:TEMP ("pp-atualizacao-" + [guid]::NewGuid())
  New-Item -ItemType Directory $tmp | Out-Null
  $zip = Join-Path $tmp "extensao.zip"
  Invoke-WebRequest "$Url/$($info.arquivo)" -OutFile $zip -TimeoutSec 120 -UseBasicParsing
  $hash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
  if ($hash -ne $info.sha256.ToLower()) { throw "o arquivo baixado nao confere (SHA-256)" }
  $novo = Join-Path $tmp "x"
  Expand-Archive $zip $novo
  if (-not (Test-Path "$novo\manifest.json")) { throw "o ZIP nao tem manifest.json" }
  New-Item -ItemType Directory -Force $Pasta | Out-Null
  # Tudo menos o manifest.json; ele por ultimo, para a extensao nunca ver versao nova com arquivos velhos.
  robocopy $novo $Pasta /MIR /XF manifest.json /NJH /NJS /NFL /NDL /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "falha ao copiar os arquivos (robocopy $LASTEXITCODE)" }
  Copy-Item "$novo\manifest.json" "$Pasta\manifest.json" -Force
  Anotar "atualizado de '$local' para '$($info.versao)'"
} catch {
  Anotar "ERRO: $($_.Exception.Message)"
  exit 1
} finally {
  if ($tmp -and (Test-Path $tmp)) { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
exit 0
