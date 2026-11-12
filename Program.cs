// 화면 오른쪽 위에 [날짜 시간 | 근무 토글] 한 줄 위젯. 실제 출퇴근은 시프티 웹이 처리한다(widget.js가 토글만 남김).
// 빌드: build.ps1 (Windows 기본 csc = C# 5 문법만 사용)
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

// 릴리스할 때 CHANGELOG.md와 함께 올림. 트레이 아이콘 툴팁과 exe 속성(파일 버전)에 표시됨
[assembly: System.Reflection.AssemblyVersion("1.4.2")]
[assembly: System.Reflection.AssemblyTitle("Shiftee 출퇴근")] // 작업 관리자·exe 속성의 '파일 설명'

class ShifteeWidget : Form
{
    const string AppName = "Shiftee 출퇴근";
    const string StartUrl = "https://shiftee.io/app"; // 로그인 안 돼 있으면 시프티가 로그인 화면으로 보냄
    static readonly Size CompactSize = new Size(300, 64); // 96dpi 기준
    static readonly Size FullSize = new Size(420, 640);   // 로그인·확인창이 뜰 때
    static readonly string DataDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ShifteeWidget");
    static readonly string PosFile = Path.Combine(DataDir, "position.txt"); // 위젯 오른쪽 위 꼭짓점 "x,y"
    // 위젯은 Windows에 스스로 아무것도 등록하지 않음(자동 실행·시작 메뉴). 서명 없는 exe가 자동 실행에 자기를 등록하면
    // 백신(V3 등)이 악성 행위(Persistence/AutoRun)로 차단함 → 자동 실행은 사용자가 시작 프로그램 폴더에 바로가기를 넣음
    const string LegacyRunKey = @"Software\Microsoft\Windows\CurrentVersion\Run"; // 1.3.0까지 쓰던 자동 실행 등록 (삭제할 때 지움)
    static readonly string LegacyStartMenuLnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AppName + ".lnk");

    readonly WebView2 web = new WebView2();
    readonly NotifyIcon tray = new NotifyIcon();
    readonly float scale;
    static bool firstRun = !Directory.Exists(DataDir); // WebView2가 폴더를 만들기 전에 판단
    Point? anchor = LoadAnchor(); // 드래그로 옮긴 위치. null이면 화면 오른쪽 위
    Size modeSize; // 현재 모드의 96dpi 기준 크기
    bool quitting;

    ShifteeWidget()
    {
        Text = AppName;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); // build.ps1이 exe에 넣은 ShifteeWidget.ico
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        MaximizeBox = false; // 창 메뉴의 최대화·최소화 항목 비활성 (더블클릭 최대화는 WndProc에서 막음)
        MinimizeBox = false;
        StartPosition = FormStartPosition.Manual;
        using (var g = CreateGraphics()) scale = g.DpiX / 96f;
        SetMode(CompactSize); // 로그인 화면·확인창일 때만 widget.js가 펼침
        ResizeEnd += delegate { if (modeSize == CompactSize) SaveAnchor(new Point(Right, Top)); }; // 드래그 끝나면 위치 기억
        web.Dock = DockStyle.Fill;
        Controls.Add(web);

        tray.Icon = Icon;
        tray.Text = AppName + " " + typeof(ShifteeWidget).Assembly.GetName().Version.ToString(3); // 예: "Shiftee 출퇴근 1.1.0"
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add("열기", null, delegate { ShowWidget(); });
        tray.ContextMenuStrip.Items.Add("새로고침", null, delegate { if (web.CoreWebView2 != null) web.CoreWebView2.Navigate(StartUrl); });
        tray.ContextMenuStrip.Items.Add("시작 프로그램 폴더 열기", null, delegate { OpenStartupFolders(); });
        tray.ContextMenuStrip.Items.Add("위치 초기화 (오른쪽 위)", null, delegate { SaveAnchor(null); SetMode(modeSize); });
        tray.ContextMenuStrip.Items.Add("출퇴근 장소 다시 고르기", null, delegate { ForgetArea(); });
        tray.ContextMenuStrip.Items.Add(new ToolStripSeparator());
        tray.ContextMenuStrip.Items.Add("위젯 삭제...", null, delegate { Uninstall(); });
        tray.ContextMenuStrip.Items.Add("종료", null, delegate { quitting = true; Close(); });
        tray.MouseClick += (s, e) => { if (e.Button == MouseButtons.Left) ShowWidget(); };
        tray.Visible = true;
        if (firstRun) tray.ShowBalloonTip(10000, AppName, "PC를 켤 때 자동으로 실행하려면 이 아이콘을 우클릭 → '시작 프로그램 폴더 열기'를 누르세요.", ToolTipIcon.Info);

        // 절전 해제(데스크톱) / 잠금 해제(모던 스탠바이 노트북은 절전 해제 알림이 안 옴) 때 새로고침
        // → 풀린 로그인은 바로 로그인 화면으로, 휴대폰으로 찍은 출퇴근은 토글에 반영
        SystemEvents.PowerModeChanged += OnPowerModeChanged;
        SystemEvents.SessionSwitch += OnSessionSwitch;
    }

    void OnPowerModeChanged(object s, PowerModeChangedEventArgs e) { if (e.Mode == PowerModes.Resume) BeginInvoke((Action)Reload); }
    void OnSessionSwitch(object s, SessionSwitchEventArgs e) { if (e.Reason == SessionSwitchReason.SessionUnlock) BeginInvoke((Action)Reload); }

    DateTime lastReload;
    void Reload()
    {
        if (web.CoreWebView2 == null || (DateTime.Now - lastReload).TotalSeconds < 10) return; // 절전·잠금 해제가 연달아 와도 한 번만
        lastReload = DateTime.Now;
        web.CoreWebView2.Navigate(StartUrl); // 네트워크가 아직이면 NavigationCompleted에서 5초마다 재시도
    }

    // widget.js가 기억해 둔 출퇴근 장소를 지움 → 다음 출퇴근 때 다시 물어봄
    const string AreaKey = "sftWidgetArea"; // widget.js AREA_KEY와 같아야 함
    void ForgetArea()
    {
        if (web.CoreWebView2 == null) return;
        web.CoreWebView2.ExecuteScriptAsync("localStorage.removeItem('" + AreaKey + "')");
        tray.ShowBalloonTip(3000, AppName, "다음 출퇴근 때 장소를 다시 고릅니다.", ToolTipIcon.Info);
    }

    static readonly string StartupDir = Environment.GetFolderPath(Environment.SpecialFolder.Startup);

    // 트레이 '시작 프로그램 폴더 열기': 시작 프로그램 폴더와 위젯 폴더(exe 선택)를 열어 사용자가 바로가기를 넣게 함
    void OpenStartupFolders()
    {
        try
        {
            Process.Start("explorer.exe", "\"" + StartupDir + "\"");
            Process.Start("explorer.exe", "/select,\"" + Application.ExecutablePath + "\"");
        }
        catch (Exception) { }
        tray.ShowBalloonTip(15000, AppName, "ShifteeWidget.exe를 마우스 오른쪽 버튼으로 시작 프로그램 폴더에 끌어다 놓고 '여기에 바로 가기 만들기'를 고르세요.", ToolTipIcon.Info);
    }

    // 트레이 '위젯 삭제': 로그인 정보·저장된 위치·장소 기억과 자동 실행 바로가기를 지우고 종료 (시프티 출퇴근 기록은 그대로)
    // 숨은 스크립트 없이 위젯 안에서 직접 지움(백신 오탐 방지). 실행 중인 exe가 든 위젯 폴더는 마지막에 사용자가 지움
    async void Uninstall()
    {
        if (MessageBox.Show("위젯을 삭제할까요?\n\n로그인 정보와 자동 실행 바로가기가 지워집니다. 위젯 폴더는 마지막에 직접 지우면 됩니다.\n(시프티 출퇴근 기록에는 영향 없음)",
                AppName, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
        string startupLeft = null; // 못 지운 자동 실행 항목 → 마지막 안내창에 알림 (조용히 넘어가면 PC를 켤 때 계속 실행됨)
        try
        {
            foreach (string f in Directory.GetFiles(StartupDir, "*ShifteeWidget*")) // 바로가기 + 실수로 복사해 넣은 exe
                try { File.Delete(f); } catch (Exception ex) { startupLeft = f + "\n(" + ex.Message + ")"; }
        }
        catch (Exception) { }
        try { File.Delete(LegacyStartMenuLnk); } catch (Exception) { }
        try { using (var k = Registry.CurrentUser.OpenSubKey(LegacyRunKey, true)) if (k != null) k.DeleteValue("ShifteeWidget", false); } catch (Exception) { }

        // WebView2 브라우저 프로세스가 로그인 폴더를 놓아야 지워짐 → 닫고 끝날 때까지 기다린 뒤 삭제
        var exited = new TaskCompletionSource<bool>();
        if (web.CoreWebView2 != null) web.CoreWebView2.Environment.BrowserProcessExited += (s, a) => exited.TrySetResult(true);
        else exited.TrySetResult(true);
        Controls.Remove(web);
        web.Dispose();
        await Task.WhenAny(exited.Task, Task.Delay(5000));
        for (int i = 0; i < 10 && Directory.Exists(DataDir); i++)
        {
            try { Directory.Delete(DataDir, true); } catch (Exception) { }
            if (Directory.Exists(DataDir)) await Task.Delay(500); // C# 5는 catch 안에서 await 불가
        }

        string folder = Application.StartupPath;
        // Windows '압축 풀기'는 ShifteeWidget-<버전> 폴더 안에 ShifteeWidget 폴더를 하나 더 만듦 → 바깥 폴더에 위젯 폴더만 있으면 바깥 폴더를 지우라고 안내
        var outer = Directory.GetParent(folder);
        if (outer != null && outer.Parent != null && outer.Name.StartsWith("ShifteeWidget", StringComparison.OrdinalIgnoreCase) && outer.GetFileSystemInfos().Length == 1)
            folder = outer.FullName;
        string msg = Directory.Exists(DataDir)
            ? "로그인 정보를 다 지우지 못했습니다. 이 폴더를 직접 지워 주세요:\n" + DataDir + "\n\n그다음 위젯 폴더를 지우면 끝납니다:\n" + folder
            : "로그인 정보를 지웠습니다.\n\n마지막으로 위젯 폴더를 지우면 끝납니다:\n" + folder;
        if (startupLeft != null) msg = "자동 실행 바로가기를 지우지 못했습니다. 직접 지워 주세요:\n" + startupLeft + "\n\n" + msg;
        MessageBox.Show(msg, AppName);
        if (startupLeft != null) try { Process.Start("explorer.exe", "\"" + StartupDir + "\""); } catch (Exception) { }
        try { Process.Start("explorer.exe", "/select,\"" + folder + "\""); } catch (Exception) { }
        quitting = true;
        Close();
    }

    // 테두리 없는 창에도 그림자
    protected override CreateParams CreateParams
    {
        get { var cp = base.CreateParams; cp.ClassStyle |= 0x20000; /* CS_DROPSHADOW */ return cp; }
    }

    // 카드(드래그 영역)를 더블클릭하면 창이 전체화면으로 최대화됨. 테두리 없는 창은 MaximizeBox=false로 안 막혀서 메시지 단계에서 차단
    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x00A3 /* WM_NCLBUTTONDBLCLK */) return;
        if (m.Msg == 0x0112 /* WM_SYSCOMMAND */ && (m.WParam.ToInt64() & 0xFFF0) == 0xF030 /* SC_MAXIMIZE */) return;
        base.WndProc(ref m);
    }

    // 그 밖의 경로(ShowWindow 등)로 최대화되면 바로 원래 크기로
    protected override void OnResize(EventArgs e)
    {
        base.OnResize(e);
        if (WindowState == FormWindowState.Maximized) WindowState = FormWindowState.Normal;
    }

    // Windows 11 둥근 모서리 (Windows 10에선 무시됨)
    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int round = 2; // DWMWCP_ROUND
        DwmSetWindowAttribute(Handle, 33 /* DWMWA_WINDOW_CORNER_PREFERENCE */, ref round, sizeof(int));
    }

    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    // 기본 브라우저로 시프티 열기. 페이지가 보낸 값이라 https://shiftee.io 주소만 허용
    static void OpenShifteeInBrowser(string url)
    {
        Uri u;
        if (!Uri.TryCreate(url, UriKind.Absolute, out u) || u.Scheme != Uri.UriSchemeHttps || u.Host != "shiftee.io") return;
        try { Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); }
        catch (Exception) { }
    }

    // widget.js가 보내는 모드: "compact" | "popup:<높이>" (카드 폭 그대로 아래로 늘림) | "full"
    void OnModeMessage(string m)
    {
        int h;
        if (m == "compact") SetMode(CompactSize);
        else if (m.StartsWith("popup:") && int.TryParse(m.Substring(6), out h))
            SetMode(new Size(CompactSize.Width, Math.Max(CompactSize.Height, Math.Min(h, FullSize.Height))));
        else SetMode(FullSize);
    }

    // 오른쪽 위 꼭짓점(anchor)을 기준으로 크기만 바꾸고, 커져도 화면 밖으로 안 나가게 맞춘다 (s는 96dpi 기준)
    void SetMode(Size s)
    {
        modeSize = s;
        int w = (int)(s.Width * scale), h = (int)(s.Height * scale), m = (int)(12 * scale);
        Rectangle wa = anchor.HasValue ? Screen.FromPoint(anchor.Value).WorkingArea : Screen.PrimaryScreen.WorkingArea;
        Point a = anchor.HasValue ? anchor.Value : new Point(wa.Right - m, wa.Top + m);
        int x = Math.Max(wa.Left, Math.Min(a.X - w, wa.Right - w));
        int y = Math.Max(wa.Top, Math.Min(a.Y, wa.Bottom - h));
        Bounds = new Rectangle(x, y, w, h);
    }

    static Point? LoadAnchor()
    {
        try
        {
            string[] p = File.ReadAllText(PosFile).Split(',');
            var pt = new Point(int.Parse(p[0]), int.Parse(p[1]));
            foreach (Screen s in Screen.AllScreens) // 모니터 구성이 바뀌어 화면 밖이면 기본 위치
                if (s.WorkingArea.Contains(pt.X - 1, pt.Y)) return pt;
        }
        catch (Exception) { } // 처음이거나 파일이 깨졌으면 기본 위치
        return null;
    }

    void SaveAnchor(Point? a)
    {
        anchor = a;
        try
        {
            if (!a.HasValue) { File.Delete(PosFile); return; }
            Directory.CreateDirectory(DataDir);
            File.WriteAllText(PosFile, a.Value.X + "," + a.Value.Y);
        }
        catch (IOException) { }
    }

    protected override async void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        try
        {
            // 로그인 쿠키를 고정 폴더에 저장해서 재부팅해도 로그인 유지
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(DataDir, "WebView2"));
            await web.EnsureCoreWebView2Async(env);
            var core = web.CoreWebView2;
            core.Settings.IsNonClientRegionSupportEnabled = true; // CSS app-region: drag 로 창 끌기

            // 시프티 상담 채팅(Tawk.to)은 위젯에서 아예 안 불러옴
            core.AddWebResourceRequestedFilter("*tawk.to*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (s, a) => { a.Response = env.CreateWebResourceResponse(null, 403, "Blocked", ""); };

            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                File.ReadAllText(Path.Combine(Application.StartupPath, "widget.js")));
            core.WebMessageReceived += (s, a) =>
            {
                string m = a.TryGetWebMessageAsString();
                if (m.StartsWith("open:")) OpenShifteeInBrowser(m.Substring(5)); // 오류창 [근무일정 생성 요청]
                else OnModeMessage(m);
            };

            // 부팅 직후 네트워크가 아직 안 잡혔으면 5초 뒤 다시 시도
            core.NavigationCompleted += async (s, a) =>
            {
                if (a.IsSuccess) return;
                await Task.Delay(5000);
                core.Navigate(StartUrl);
            };
            core.Navigate(StartUrl);
        }
        catch (Exception ex)
        {
            MessageBox.Show("WebView2를 시작하지 못했습니다.\n" + ex.Message +
                "\n\nMicrosoft Edge WebView2 런타임을 설치한 뒤 다시 실행하세요:\nhttps://go.microsoft.com/fwlink/p/?LinkId=2124703", AppName);
            quitting = true;
            Close();
        }
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        // UserClosing = Alt+F4·우클릭 메뉴 '닫기', None = 다른 프로그램이 보낸 WM_CLOSE. 윈도우 종료·작업관리자는 그대로 종료
        if (!quitting && (e.CloseReason == CloseReason.UserClosing || e.CloseReason == CloseReason.None))
        {
            e.Cancel = true; // Alt+F4·우클릭 메뉴 '닫기'로 실수로 사라지지 않게. 종료는 트레이 메뉴로만
            return;
        }
        SystemEvents.PowerModeChanged -= OnPowerModeChanged; // 정적 이벤트라 직접 해제
        SystemEvents.SessionSwitch -= OnSessionSwitch;
        tray.Visible = false;
        base.OnFormClosing(e);
    }

    void ShowWidget()
    {
        Show();
        TopMost = true; // 다른 창 뒤에 있어도 맨 앞으로
        TopMost = false;
        Activate();
    }

    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();

    [STAThread]
    static void Main()
    {
        bool isNew;
        using (new Mutex(true, "ShifteeWidget.SingleInstance", out isNew))
        {
            // 이미 떠 있으면 새로 띄우지 않고 그 위젯을 맨 앞으로 (exe나 바로가기를 다시 실행했을 때)
            var showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, "ShifteeWidget.Show");
            if (!isNew) { showEvent.Set(); return; }

            SetProcessDPIAware(); // 고해상도 모니터에서 흐릿하게 보이지 않도록
            Application.EnableVisualStyles();
            // exe만 시작 프로그램 폴더 등에 복사하면 옆에 DLL이 없어 생성자에서 아무 표시 없이 죽음 → 이유를 알려 줌
            if (!File.Exists(Path.Combine(Application.StartupPath, "Microsoft.Web.WebView2.Core.dll")))
            {
                MessageBox.Show("위젯 폴더 밖에서 실행되어 시작할 수 없습니다.\n" + Application.ExecutablePath +
                    "\n\n이 exe는 복사본입니다. 지운 뒤, 위젯 폴더의 ShifteeWidget.exe를 마우스 오른쪽 버튼으로 시작 프로그램 폴더에 끌어다 놓고 '여기에 바로 가기 만들기'를 고르세요.",
                    AppName, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                try { Process.Start("explorer.exe", "/select,\"" + Application.ExecutablePath + "\""); } catch (Exception) { }
                return;
            }
            var form = new ShifteeWidget();
            new Thread(() =>
            {
                while (showEvent.WaitOne())
                    try { form.BeginInvoke((Action)form.ShowWidget); } catch (Exception) { } // 창 생성 전·종료 중이면 무시
            }) { IsBackground = true }.Start();
            Application.Run(form);
        }
    }
}
