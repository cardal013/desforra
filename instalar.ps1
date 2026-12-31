# Instala ou atualiza a Desforra no Windows: confirma o Python e o git e cria o atalho no ambiente de trabalho.
# Não precisa de administrador.
$versaoMinima = [Version]'3.9'

function Get-VersaoDoPython {
    # O Desforra.exe procura o Python no PATH e nas pastas onde ele se instala; aqui procura-se nos mesmos sítios.
    $candidatos = @(Get-Command python.exe -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
    $candidatos += @(Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe", "$env:ProgramFiles\Python3*\python.exe" -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
    foreach ($python in $candidatos) {
        # O Windows põe em WindowsApps um "python" vazio que só abre a loja.
        if ((Get-Item $python).Length -eq 0) { continue }
        $texto = & $python -c "import sys; print('%d.%d' % sys.version_info[:2])"
        if ($texto) { [Version]$texto }
    }
}

$python = Get-VersaoDoPython | Sort-Object -Descending | Select-Object -First 1
if ($null -eq $python -or $python -lt $versaoMinima) {
    Write-Host "Falta o Python $versaoMinima ou mais recente. Instala-o com este comando e corre isto outra vez numa janela nova:" -ForegroundColor Yellow
    Write-Host "  winget install --id Python.Python.3.13 -e --scope user"
    exit 1
}
if ($null -eq (Get-Command git.exe -ErrorAction SilentlyContinue)) {
    Write-Host "Falta o git, que é o que atualiza a app. Instala-o com este comando e corre isto outra vez numa janela nova:" -ForegroundColor Yellow
    Write-Host "  winget install --id Git.Git -e"
    exit 1
}

$ambienteDeTrabalho = [Environment]::GetFolderPath('Desktop')
$atalho = (New-Object -ComObject WScript.Shell).CreateShortcut("$ambienteDeTrabalho\Desforra.lnk")
$atalho.TargetPath = "$PSScriptRoot\Desforra.exe"
$atalho.Arguments = ""
$atalho.WorkingDirectory = $PSScriptRoot
$atalho.IconLocation = "$PSScriptRoot\web\icone.ico"
$atalho.Save()
Write-Host "Desforra instalada. Abre-a pelo atalho no ambiente de trabalho." -ForegroundColor Green
