using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;

namespace PCHardwareDetective
{
    static class Program
    {
        private static NotifyIcon trayIcon;
        private static Process nodeServerProcess;
        private static Process browserWindowProcess;
        private static string appUrl = "http://localhost:3456";

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            try
            {
                // Ensure single instance
                bool createdNew;
                using (Mutex mutex = new Mutex(true, "PCHardwareDetectiveMutex_v2", out createdNew))
                {
                    if (!createdNew)
                    {
                        OpenAppWindow();
                        return;
                    }

                    // Start node server if not already running
                    StartNodeServerIfNeeded();

                    // Setup Tray Icon
                    SetupTrayIcon();

                    // Open standalone app window
                    OpenAppWindow();

                    // Keep message loop running in background for tray icon
                    Application.Run(new ApplicationContext());
                }
            }
            catch { }
        }

        private static bool IsServerRunning()
        {
            try
            {
                using (var client = new System.Net.Sockets.TcpClient())
                {
                    var result = client.BeginConnect("127.0.0.1", 3456, null, null);
                    bool success = result.AsyncWaitHandle.WaitOne(300);
                    if (success && client.Connected)
                    {
                        client.EndConnect(result);
                        return true;
                    }
                    return false;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void StartNodeServerIfNeeded()
        {
            if (IsServerRunning()) return;

            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string serverJsPath = Path.Combine(baseDir, "server.js");

            // Look for server.js in subfolder if exe is in parent folder
            if (!File.Exists(serverJsPath))
            {
                string subPath = Path.Combine(baseDir, "PC-Hardware-Detective", "server.js");
                if (File.Exists(subPath))
                {
                    baseDir = Path.Combine(baseDir, "PC-Hardware-Detective");
                    serverJsPath = subPath;
                }
            }

            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = "node.exe";
                psi.Arguments = "\"" + serverJsPath + "\"";
                psi.WorkingDirectory = baseDir;
                psi.CreateNoWindow = true;
                psi.UseShellExecute = false;
                psi.WindowStyle = ProcessWindowStyle.Hidden;

                nodeServerProcess = Process.Start(psi);

                // Wait up to 6 seconds for server to start
                for (int i = 0; i < 20; i++)
                {
                    Thread.Sleep(300);
                    if (IsServerRunning()) break;
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("No se pudo iniciar el servidor local de Node.js.\n\nError: " + ex.Message, 
                    "PC Hardware Detective", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private static void SetupTrayIcon()
        {
            trayIcon = new NotifyIcon();
            trayIcon.Text = "PC Hardware Detective: Caja Negra Activa";

            string iconPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app.ico");
            if (!File.Exists(iconPath))
            {
                string subPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "PC-Hardware-Detective", "app.ico");
                if (File.Exists(subPath)) iconPath = subPath;
            }

            if (File.Exists(iconPath))
            {
                try { trayIcon.Icon = new Icon(iconPath); }
                catch { trayIcon.Icon = SystemIcons.Shield; }
            }
            else
            {
                trayIcon.Icon = SystemIcons.Shield;
            }

            ContextMenu menu = new ContextMenu();
            menu.MenuItems.Add("🖥️ Abrir Panel de Control", (s, e) => OpenAppWindow());
            menu.MenuItems.Add("-");
            menu.MenuItems.Add("🛡️ Caja Negra: Grabando en Segundo Plano").Enabled = false;
            menu.MenuItems.Add("-");
            menu.MenuItems.Add("❌ Salir de Hardware Detective", (s, e) => ExitApplication());

            trayIcon.ContextMenu = menu;
            trayIcon.Visible = true;
            trayIcon.DoubleClick += (s, e) => OpenAppWindow();

            trayIcon.ShowBalloonTip(3000, "PC Hardware Detective Activo", 
                "La Caja Negra está grabando en segundo plano para proteger tu equipo en juegos.", ToolTipIcon.Info);
        }

        private static void OpenAppWindow()
        {
            string edgePath = @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe";
            if (!File.Exists(edgePath))
                edgePath = @"C:\Program Files\Microsoft\Edge\Application\msedge.exe";

            string chromePath = @"C:\Program Files\Google\Chrome\Application\chrome.exe";
            if (!File.Exists(chromePath))
                chromePath = @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe";

            try
            {
                if (File.Exists(edgePath))
                {
                    ProcessStartInfo psi = new ProcessStartInfo(edgePath, 
                        string.Format("--app=\"{0}\" --window-size=1300,880", appUrl));
                    browserWindowProcess = Process.Start(psi);
                }
                else if (File.Exists(chromePath))
                {
                    ProcessStartInfo psi = new ProcessStartInfo(chromePath, 
                        string.Format("--app=\"{0}\" --window-size=1300,880", appUrl));
                    browserWindowProcess = Process.Start(psi);
                }
                else
                {
                    Process.Start(appUrl);
                }
            }
            catch (Exception ex)
            {
                Process.Start(appUrl);
            }
        }

        private static void ExitApplication()
        {
            if (trayIcon != null)
            {
                trayIcon.Visible = false;
                trayIcon.Dispose();
            }

            if (nodeServerProcess != null && !nodeServerProcess.HasExited)
            {
                try { nodeServerProcess.Kill(); } catch { }
            }

            Application.Exit();
            Environment.Exit(0);
        }
    }
}
