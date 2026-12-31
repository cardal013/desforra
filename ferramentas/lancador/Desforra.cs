// Abre a Desforra com dois cliques: procura o Python e arranca o servidor.py que está na mesma pasta.
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("Desforra")]
[assembly: AssemblyProduct("Desforra")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Lancador
{
    [STAThread]
    static int Main()
    {
        string pasta = AppDomain.CurrentDomain.BaseDirectory;
        string servidor = Path.Combine(pasta, "servidor.py");
        if (!File.Exists(servidor))
        {
            return MostrarErro("Não encontro o servidor.py ao lado do Desforra.exe.\n\n"
                + "Deixa o Desforra.exe na pasta da app. Para o teres noutro sítio, cria um atalho.");
        }

        string python = ProcurarPython();
        if (python == null)
        {
            return MostrarErro("Falta o Python 3.\n\n"
                + "Instala-o a partir de python.org, com a opção \"Add python.exe to PATH\", e abre outra vez.");
        }

        var arranque = new ProcessStartInfo(python, "\"" + servidor + "\"")
        {
            WorkingDirectory = pasta,
            UseShellExecute = false,
        };
        try
        {
            Process.Start(arranque);
        }
        catch (Exception erro)
        {
            return MostrarErro("Não consegui abrir a Desforra.\n\n" + erro.Message);
        }
        return 0;
    }

    static string ProcurarPython()
    {
        string caminhos = Environment.GetEnvironmentVariable("PATH") ?? "";
        foreach (string pasta in caminhos.Split(';'))
        {
            string candidato = JuntarCaminho(pasta, "pythonw.exe");
            if (EPythonVerdadeiro(candidato))
            {
                return candidato;
            }
        }

        string locais = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string programas = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        foreach (string raiz in new[] { Path.Combine(locais, @"Programs\Python"), programas })
        {
            if (!Directory.Exists(raiz))
            {
                continue;
            }
            string instalado = Directory.GetDirectories(raiz, "Python3*")
                .Select(pasta => Path.Combine(pasta, "pythonw.exe"))
                .Where(EPythonVerdadeiro)
                .OrderByDescending(File.GetLastWriteTime)
                .FirstOrDefault();
            if (instalado != null)
            {
                return instalado;
            }
        }
        return null;
    }

    static string JuntarCaminho(string pasta, string ficheiro)
    {
        try
        {
            return Path.Combine(pasta.Trim().Trim('"'), ficheiro);
        }
        catch (ArgumentException)
        {
            return "";
        }
    }

    // O Windows põe em WindowsApps um "python" vazio que só abre a loja.
    static bool EPythonVerdadeiro(string caminho)
    {
        return File.Exists(caminho) && new FileInfo(caminho).Length > 0;
    }

    static int MostrarErro(string mensagem)
    {
        MessageBox.Show(mensagem, "Desforra", MessageBoxButtons.OK, MessageBoxIcon.Error);
        return 1;
    }
}
