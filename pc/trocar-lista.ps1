# RF47: troca a lista do Sintonia pelo PC. Gera o pacote assinado e instala por cima, mantendo favoritos e histórico.
# Precisa do certificado "sintonia" neste PC e da TV ligada, na mesma rede e em modo desenvolvedor.
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
[Windows.Forms.Application]::EnableVisualStyles()
$raiz = Split-Path $PSScriptRoot
$arquivo = Join-Path $raiz 'lista-inicial.json'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = Join-Path $env:ProgramFiles 'nodejs\node.exe' }
if (-not $env:TIZEN_STUDIO) { $env:TIZEN_STUDIO = 'C:\tizen-studio' }
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = Join-Path $env:TIZEN_STUDIO 'jdk' }

$f = New-Object Windows.Forms.Form -Property @{ Text = 'Sintonia Player: trocar a lista da TV'; ClientSize = '640,300'; FormBorderStyle = 'FixedDialog'; MaximizeBox = $false; StartPosition = 'CenterScreen'; Font = (New-Object Drawing.Font 'Segoe UI', 10) }
function Por($tipo, $p) { $c = New-Object "Windows.Forms.$tipo" -Property $p; $f.Controls.Add($c); $c }
[void](Por Label @{ Text = 'Nome da lista'; Location = '20,18'; AutoSize = $true })
$nome = Por TextBox @{ Location = '20,42'; Size = '600,28' }
[void](Por Label @{ Text = 'Endereço (URL)'; Location = '20,82'; AutoSize = $true })
$url = Por TextBox @{ Location = '20,106'; Size = '600,28'; UseSystemPasswordChar = $true }
$ver = Por CheckBox @{ Text = 'Mostrar o endereço (contém sua senha)'; Location = '20,138'; AutoSize = $true }
$testar = Por Button @{ Text = 'Testar'; Location = '20,176'; Size = '130,38' }
$enviar = Por Button @{ Text = 'Enviar para a TV'; Location = '160,176'; Size = '180,38' }
$msg = Por Label @{ Location = '20,226'; Size = '600,64' }
$ver.Add_CheckedChanged({ $url.UseSystemPasswordChar = -not $ver.Checked })

function Dizer($t, $cor = 'Black') { $msg.ForeColor = $cor; $msg.Text = $t; [Windows.Forms.Application]::DoEvents() }
function Travar($sim) { foreach ($c in $nome, $url, $testar, $enviar) { $c.Enabled = -not $sim }; $f.ControlBox = -not $sim; [Windows.Forms.Application]::DoEvents() }

# As mensagens nunca incluem o endereço.
function Testar-Lista {
    $u = $url.Text.Trim()
    if ($u -notmatch '^https?://[^\s/]+\S*$') { Dizer 'O endereço precisa começar com http:// ou https://' 'Firebrick'; return $false }
    Dizer 'Testando a lista...'
    try {
        if ($u -match '^(https?://[^/?#]+(?:/[^?#]*)?)/get\.php\?(.*)$') {
            $i = (Invoke-RestMethod ($Matches[1] + '/player_api.php?' + $Matches[2]) -TimeoutSec 20).user_info
            if (-not $i -or "$($i.auth)" -ne '1') { Dizer 'O servidor não reconheceu o endereço, o usuário ou a senha.' 'Firebrick'; return $false }
            $vence = ''
            if ("$($i.exp_date)" -match '^\d+$') { $vence = ' Vence em ' + [DateTimeOffset]::FromUnixTimeSeconds([long]$i.exp_date).LocalDateTime.ToString('dd/MM/yyyy') + '.' }
            if ($i.status -ne 'Active') { Dizer "A conta não está ativa (situação: $($i.status)).$vence" 'Firebrick'; return $false }
            Dizer "Lista funcionando.$vence" 'DarkGreen'
        } else {
            $q = [Net.WebRequest]::Create($u); $q.Timeout = 20000; $r = $q.GetResponse()
            try { $l = New-Object IO.StreamReader($r.GetResponseStream()); $b = New-Object char[] 2000; $n = $l.Read($b, 0, 2000); $t = -join $b[0..([Math]::Max(0, $n - 1))] } finally { $q.Abort(); $r.Close() }
            if ($t -notmatch '#EXTM3U|#EXTINF') { Dizer 'O endereço responde, mas não parece uma lista M3U.' 'Firebrick'; return $false }
            Dizer 'Lista funcionando.' 'DarkGreen'
        }
        return $true
    } catch {
        $c = 0; try { $c = [int]$_.Exception.Response.StatusCode } catch { }
        if ($c -in 401, 403, 404) { Dizer 'O servidor não reconheceu o endereço, o usuário ou a senha.' 'Firebrick'; return $false }
        Dizer 'O servidor da lista não respondeu. Confira o endereço e a internet.' 'Firebrick'; return $false }
}
function Rodar($exe, $argumentos) {
    $log = [IO.Path]::GetTempFileName()
    try {
        $p = Start-Process $exe -ArgumentList $argumentos -WorkingDirectory $raiz -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError "$log.erro"
        [void]$p.Handle
        while (-not $p.HasExited) { [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 100 }
        $txt = ((Get-Content $log, "$log.erro" -ErrorAction SilentlyContinue) -join ' ') -replace 'https?://\S+', '(endereço)'
        @{ ok = ($p.ExitCode -eq 0); texto = $txt }
    } finally { Remove-Item $log, "$log.erro" -ErrorAction SilentlyContinue }
}

$testar.Add_Click({ Travar $true; try { [void](Testar-Lista) } finally { Travar $false } })
$enviar.Add_Click({
    Travar $true
    $antes = if (Test-Path $arquivo) { [IO.File]::ReadAllText($arquivo) } else { $null }
    $feito = $false; $gravou = $false
    try {
        if (-not (Testar-Lista)) { return }
        $n = $nome.Text.Trim(); if (-not $n) { $n = 'Minha lista' }
        [IO.File]::WriteAllText($arquivo, (@{ nome = $n; url = $url.Text.Trim() } | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
        $gravou = $true
        Dizer 'Gerando o pacote assinado...'
        $r = Rodar $node 'scripts\empacotar.js --perfil sintonia'
        if (-not $r.ok) { Dizer ('O pacote não foi gerado. ' + $r.texto) 'Firebrick'; return }
        Dizer 'Instalando na TV. Deixe-a ligada...'
        $r = Rodar 'powershell.exe' '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File kit\instalar.ps1 -Pacote build\Sintonia.wgt'
        if (-not $r.ok) { Dizer ('Não foi para a TV. ' + $r.texto) 'Firebrick'; return }
        $feito = $true
        Dizer 'Pronto! O Sintonia Player abriu na TV com a lista nova.' 'DarkGreen'
    } catch { Dizer 'Algo deu errado. A lista anterior foi mantida.' 'Firebrick' }
    finally {
        if ($gravou -and -not $feito -and $null -ne $antes) { [IO.File]::WriteAllText($arquivo, $antes, (New-Object Text.UTF8Encoding $false)) }
        Travar $false
    }
})

if (Test-Path $arquivo) { try { $j = [IO.File]::ReadAllText($arquivo) | ConvertFrom-Json; $nome.Text = $j.nome; $url.Text = $j.url } catch { Dizer 'A lista guardada não pôde ser lida. Digite de novo.' 'Firebrick' } }
if ($env:SINTONIA_TESTE) { return }
[void]$f.ShowDialog()
