# Atualizador da extensao Preenche Passageiros (roda escondido pela tarefa agendada, a cada 30 min e ao entrar no Windows).
# Baixa versao.json do servidor; se a versao for outra, baixa o ZIP, confere o SHA-256 e troca os arquivos da pasta
# da extensao (manifest.json por ultimo). A extensao percebe e se recarrega sozinha. Nao precisa de administrador.
param(
  [string]$Url = "https://preenche-passageiros-atualizacao.kalepbaptista.workers.dev",
  [string]$Pasta = "$env:LOCALAPPDATA\PreenchePassageiros\extensao"
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$base = Split-Path $Pasta
New-Item -ItemType Directory -Force $base | Out-Null
$log = Join-Path $base "atualizador.log"
function Anotar($t) {
  Add-Content -Path $log -Value "$(Get-Date -Format s)  $t" -Encoding UTF8
  if ((Get-Item $log).Length -gt 100KB) { Get-Content $log -Tail 200 | Set-Content $log -Encoding UTF8 }
}
$tmp = $null
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $info = Invoke-RestMethod "$Url/versao.json?t=$(Get-Date -UFormat %s)" -TimeoutSec 30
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
