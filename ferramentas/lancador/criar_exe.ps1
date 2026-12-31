# Volta a criar o Desforra.exe com o compilador de C# que vem com o Windows.
$pastaApp = Split-Path (Split-Path $PSScriptRoot)
$compilador = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $compilador /nologo /utf8output /codepage:65001 /target:winexe /optimize "/out:$pastaApp\Desforra.exe" "/win32icon:$pastaApp\web\icone.ico" /reference:System.Windows.Forms.dll "$PSScriptRoot\Desforra.cs"
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}
"Criado: $pastaApp\Desforra.exe"
