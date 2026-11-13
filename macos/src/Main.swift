import AppKit

final class AppDelegate: NSObject, NSApplicationDelegate {
    var window: NSWindow!
    var status: NSTextField!
    var heading: NSTextField!
    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let item = NSMenuItem()
        menu.addItem(item)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "退出口袋字卡", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        item.submenu = appMenu
        NSApp.mainMenu = menu
        window = NSWindow(contentRect:NSRect(x:0,y:0,width:450,height:210),styleMask:[.titled,.closable],backing:.buffered,defer:false)
        window.title = "口袋字卡"
        window.center()
        let title = NSTextField(labelWithString:"正在打開口袋字卡…")
        heading = title
        title.font = .systemFont(ofSize:23,weight:.semibold)
        title.frame = NSRect(x:28,y:139,width:400,height:34)
        status = NSTextField(wrappingLabelWithString:"啟動本機服務和 AI，稍後會打開詞庫管理頁。")
        status.font = .systemFont(ofSize:13)
        status.frame = NSRect(x:28,y:48,width:394,height:76)
        window.contentView?.addSubview(title)
        window.contentView?.addSubview(status)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        DispatchQueue.global(qos:.userInitiated).async { self.launch() }
    }
    func launch() {
        guard let resources = Bundle.main.resourceURL else { return }
        let process = Process()
        process.executableURL = URL(fileURLWithPath:"/usr/bin/python3")
        process.arguments = [resources.appendingPathComponent("launch.py").path]
        process.environment = ProcessInfo.processInfo.environment.merging(["PYTHONDONTWRITEBYTECODE":"1"], uniquingKeysWith: { _, new in new })
        let output = Pipe(), errors = Pipe()
        process.standardOutput = output; process.standardError = errors
        do {
            try process.run(); process.waitUntilExit()
            let result = String(data:output.fileHandleForReading.readDataToEndOfFile(),encoding:.utf8)?.trimmingCharacters(in:.whitespacesAndNewlines) ?? ""
            let detail = String(data:errors.fileHandleForReading.readDataToEndOfFile(),encoding:.utf8) ?? ""
            DispatchQueue.main.async {
                if process.terminationStatus == 0, let url = URL(string:result), url.host == "localhost" {
                    NSWorkspace.shared.open(url)
                    self.heading.stringValue = "口袋字卡已啟動"
                    self.status.stringValue = "同一 Wi-Fi 打開手機 App，就會自動同步。關閉此視窗不影響連接；電腦重啟後再雙擊桌面圖示。"
                    self.status.frame = NSRect(x:28,y:82,width:394,height:48)
                    let manage = NSButton(title:"打開詞庫管理",target:self,action:#selector(self.openManager))
                    manage.frame = NSRect(x:28,y:28,width:182,height:34)
                    manage.bezelStyle = .rounded
                    let phone = NSButton(title:"連接手機",target:self,action:#selector(self.openPhone))
                    phone.frame = NSRect(x:228,y:28,width:182,height:34)
                    phone.bezelStyle = .rounded
                    self.window.contentView?.addSubview(manage)
                    self.window.contentView?.addSubview(phone)
                } else { self.status.stringValue = detail.isEmpty ? "未能啟動，請重新打開口袋字卡。" : detail }
            }
        } catch { DispatchQueue.main.async { self.status.stringValue = "未能啟動：\(error.localizedDescription)" } }
    }
    @objc func openManager(){ NSWorkspace.shared.open(URL(string:"http://localhost:8765/admin.html")!) }
    @objc func openPhone(){ NSWorkspace.shared.open(URL(string:"http://localhost:8765/admin.html#phone")!) }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}
let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
