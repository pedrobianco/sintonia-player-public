# Instala o Sintonia numa TV Samsung a partir de qualquer PC com Windows, sem Tizen Studio.
# A TV precisa estar em modo desenvolvedor com o IP deste PC, e o código dela (DUID) precisa estar no pacote.
# Não altera nada no PC além de guardar o sdb, a ferramenta da Samsung, na pasta temporária.
param([string]$TV, [string]$Pacote, [string]$Sdb, [switch]$SoCodigo)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
$APP = 'SintoniaTv.app'
$SDB_URL = 'https://download.tizen.org/sdk/tizenstudio/official/binary/sdb_4.2.36_windows-64.zip'
$SDB_SHA = '829C504DB12CE3E9A598A457762A030D606836CEC916C45438623618FC94333C'
$tmp = Join-Path $env:TEMP 'sintonia-tv'

function Parar($m) { Write-Host "`n$m" -ForegroundColor Yellow; exit 1 }
function Passo($m) { Write-Host "> $m" -ForegroundColor Cyan }
function Info($ip) { try { $d = (Invoke-RestMethod "http://${ip}:8001/api/v2/" -TimeoutSec 4).device; $d.name = [Net.WebUtility]::HtmlDecode($d.name); $d } catch { $null } }
# O sdb escreve avisos na saída de erro; no PowerShell 5 isso viraria exceção.
function Sdb { $ErrorActionPreference = 'Continue'; (& $script:Sdb @args 2>&1 | ForEach-Object { "$_" }) -join "`n" }

# Só redes domésticas: VPNs podem ter outros aparelhos, de outras pessoas.
$redes = @(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' -and $_.IPv4Address.IPAddress -match '^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\.' })
$meus = @($redes | ForEach-Object { $_.IPv4Address.IPAddress })
if (-not $meus) { Parar 'Este PC está sem rede. Conecte na mesma rede da TV.' }

if (-not $TV) {
    Passo 'Procurando a TV na rede'
    $tentativas = foreach ($ip in $meus) {
        $base = $ip.Substring(0, $ip.LastIndexOf('.') + 1)
        foreach ($n in 1..254) { $c = New-Object Net.Sockets.TcpClient; @{ ip = "$base$n"; c = $c; t = $c.ConnectAsync("$base$n", 8001) } }
    }
    Start-Sleep 3
    $tvs = @(foreach ($x in $tentativas) {
        if ($x.t.Status -eq 'RanToCompletion') { $d = Info $x.ip; if ($d -and $d.type -like '*Samsung*') { [pscustomobject]@{ IP = $x.ip; Nome = $d.name; Modelo = $d.modelName } } }
        $x.c.Close()
    })
    if (-not $tvs) { Parar 'Nenhuma TV Samsung encontrada. Ligue a TV na mesma rede deste PC (sem Wi-Fi de convidados) e tente de novo.' }
    if ($tvs.Count -gt 1) {
        for ($i = 0; $i -lt $tvs.Count; $i++) { Write-Host ("  {0}. {1} ({2}, {3})" -f ($i + 1), $tvs[$i].Nome, $tvs[$i].Modelo, $tvs[$i].IP) }
        $r = 0
        while ($r -lt 1 -or $r -gt $tvs.Count) { [void][int]::TryParse((Read-Host 'Número da TV'), [ref]$r) }
        $TV = $tvs[$r - 1].IP
    } else { $TV = $tvs[0].IP }
}
$d = Info $TV
if (-not $d) { Parar "A TV em $TV não respondeu. Confira se ela está ligada e na mesma rede." }
Write-Host "  $($d.name), $($d.modelName), $TV"
if ("$($d.developerMode)" -eq '0') { Parar "A TV não está em modo desenvolvedor. Em Apps, digite 12345, escolha On e ponha o IP $($meus -join ' ou '). Depois reinicie a TV segurando o botão de desligar." }
if ($d.developerIP -and $meus -notcontains $d.developerIP) { Parar "A TV só aceita o PC $($d.developerIP), mas este é o $($meus -join ' ou '). Em Apps, digite 12345, troque o IP e reinicie a TV." }

if (-not $Sdb) { $Sdb = Join-Path $tmp 'data\tools\sdb.exe' }
if (-not (Test-Path $Sdb)) {
    Passo 'Baixando a ferramenta da Samsung (2 MB)'
    New-Item -ItemType Directory -Force $tmp | Out-Null
    $zip = Join-Path $tmp 'sdb.zip'
    Invoke-WebRequest $SDB_URL -OutFile $zip -UseBasicParsing
    if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $SDB_SHA) { Remove-Item $zip; Parar 'O arquivo baixado não confere com o original da Samsung. Nada foi executado.' }
    Expand-Archive $zip $tmp -Force
    $Sdb = (Get-ChildItem $tmp -Recurse -Filter sdb.exe | Select-Object -First 1).FullName
}
$script:Sdb = $Sdb

Passo 'Conectando'
[void](Sdb connect $TV)
$serial = "${TV}:26101"
$linha = (Sdb devices) -split "`n" | Where-Object { $_ -like "$serial*" }
if ($linha -notmatch '\sdevice\s') { Parar "A TV não aceitou a conexão. Reinicie a TV segurando o botão de desligar e aceite o pedido, se aparecer na tela.`n$linha" }
$codigo = ((Sdb -s $serial shell 0 getduid) -split "`n" | Where-Object { $_.Trim() } | Select-Object -Last 1).Trim()
Write-Host "  Código desta TV (DUID): $codigo"
if ($SoCodigo) { exit 0 }

if (-not $Pacote) { $Pacote = Join-Path $PSScriptRoot 'Sintonia.wgt' }
if (-not (Test-Path $Pacote)) { Parar "Falta o arquivo Sintonia.wgt nesta pasta. Gere o pacote com o código $codigo no certificado." }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [IO.Compression.ZipFile]::OpenRead((Resolve-Path $Pacote).Path)
try { $l = New-Object IO.StreamReader($z.GetEntry('signature1.xml').Open()); $xml = $l.ReadToEnd(); $l.Close() } finally { $z.Dispose() }
$certs = [regex]::Matches($xml, '<X509Certificate>([^<]+)<') | ForEach-Object { [Text.Encoding]::ASCII.GetString([Convert]::FromBase64String(($_.Groups[1].Value -replace '\s'))) }
if (-not ($certs -match [regex]::Escape("deviceid=$codigo"))) { Parar "Este pacote ainda não vale para esta TV. Inclua o código $codigo no certificado e gere um pacote novo." }

Passo 'Instalando'
$dir = if ((Sdb -s $serial capability) -match 'sdk_toolpath:(\S+)') { $Matches[1] } else { '/home/owner/share/tmp/sdk_tools' }
$destino = "$dir/Sintonia.wgt"
[void](Sdb -s $serial push (Resolve-Path $Pacote).Path $destino)
$r = Sdb -s $serial shell 0 vd_appinstall $APP $destino
# TV de 2017: sem a permissão do Tizen Studio, a instalação para no código 118.
$tizen = Join-Path $(if ($env:TIZEN_STUDIO) { $env:TIZEN_STUDIO } else { 'C:\tizen-studio' }) 'tools\ide\bin\tizen.bat'
if ($r -match 'install failed\[118' -and (Test-Path $tizen)) {
    Passo 'Pedindo permissão à TV'
    if (-not $env:JAVA_HOME) { $env:JAVA_HOME = (Resolve-Path (Join-Path (Split-Path $tizen) '..\..\..\jdk')).Path }
    & { $ErrorActionPreference = 'Continue'; & $tizen install-permit -s $serial 2>&1 | Out-Null }
    $r = Sdb -s $serial shell 0 vd_appinstall $APP $destino
}
if ($r -notmatch 'install completed') { Parar "A instalação falhou. Se já existe um Sintonia nesta TV, apague-o e tente de novo.`n$r" }
[void](Sdb -s $serial shell 0 was_execute $APP)
Write-Host "`nPronto! O Sintonia está abrindo na TV." -ForegroundColor Green
