// densho tray app: starts the bundled `densho` program (the same one people can run on its own), shows densho in a
// window, and lives in the tray. Closing the window hides it; Quit (tray menu) stops densho.
// All of densho itself is the web app served by the program on 127.0.0.1; this shell adds only the window, the tray,
// one instance at a time, and starting with the computer.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Mutex;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, RunEvent, Url, WindowEvent, Wry,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_shell::{process::CommandChild, process::CommandEvent, ShellExt};

struct TrayTexts {
    open: MenuItem<Wry>,
    browser: MenuItem<Wry>,
    setup: MenuItem<Wry>,
    auto: CheckMenuItem<Wry>,
    quit: MenuItem<Wry>,
}

// The language chosen in densho, which prints `DENSHO_LANG=el|en` when it starts and when it changes.
fn set_lang(app: &AppHandle, lang: &str) {
    let t = match lang {
        "el" => ["Άνοιγμα του densho", "Άνοιγμα στον browser", "Σύνδεση του Claude, backup…", "Να ξεκινάει με τον υπολογιστή", "Κλείσιμο του densho"],
        _ => ["Open densho", "Open in the browser", "Connect Claude, backups…", "Start with the computer", "Quit densho"],
    };
    if let Some(m) = app.state::<Densho>().menu.lock().unwrap().as_ref() {
        let _ = m.open.set_text(t[0]);
        let _ = m.browser.set_text(t[1]);
        let _ = m.setup.set_text(t[2]);
        let _ = m.auto.set_text(t[3]);
        let _ = m.quit.set_text(t[4]);
    }
}

#[derive(Default)]
struct Densho {
    child: Mutex<Option<CommandChild>>,
    base: Mutex<Option<String>>, // http://127.0.0.1:<port>
    menu: Mutex<Option<TrayTexts>>,
}

fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

fn status(app: &AppHandle, text: &str) {
    if let Some(w) = app.get_webview_window("main") {
        let t = text.replace('\\', "\\\\").replace('\'', "\\'");
        let _ = w.eval(&format!("document.querySelector('p') && (document.querySelector('p').textContent = '{t}')"));
    }
}

fn go(app: &AppHandle, url: &str) {
    if let (Some(w), Ok(u)) = (app.get_webview_window("main"), Url::parse(url)) {
        let _ = w.navigate(u);
    }
}

// Run the program with these arguments and hand every `DENSHO_LINK=` line it prints to `on_link`.
fn run_densho(app: &AppHandle, args: &[&str], keep: bool, on_link: impl Fn(&AppHandle, String) + Send + 'static) {
    let cmd = match app.shell().sidecar("densho") {
        Ok(c) => c.args(args),
        Err(e) => { status(app, &format!("densho could not start: {e}")); return; }
    };
    let (mut rx, child) = match cmd.spawn() {
        Ok(x) => x,
        Err(e) => { status(app, &format!("densho could not start: {e}")); return; }
    };
    if keep {
        *app.state::<Densho>().child.lock().unwrap() = Some(child);
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut got = false;
        while let Some(ev) = rx.recv().await {
            match ev {
                CommandEvent::Stdout(line) => {
                    let s = String::from_utf8_lossy(&line);
                    for l in s.lines() {
                        if let Some(url) = l.trim().strip_prefix("DENSHO_LINK=") {
                            got = true;
                            on_link(&app, url.to_string());
                        } else if let Some(lang) = l.trim().strip_prefix("DENSHO_LANG=") {
                            set_lang(&app, lang);
                        }
                    }
                }
                CommandEvent::Stderr(line) => eprintln!("[densho] {}", String::from_utf8_lossy(&line)),
                CommandEvent::Terminated(t) => {
                    if !got && t.code != Some(0) {
                        status(&app, &format!("densho stopped (exit {:?}). Is another program using port 4747?", t.code));
                        show(&app);
                    }
                }
                _ => {}
            }
        }
    });
}

fn main() {
    let hidden = std::env::args().any(|a| a == "--hidden"); // started with the computer: stay in the tray
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| show(app)))
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .manage(Densho::default())
        .setup(move |app| {
            let h = app.handle().clone();

            // tray
            let open = MenuItem::with_id(app, "open", "Open densho", true, None::<&str>)?;
            let browser = MenuItem::with_id(app, "browser", "Open in the browser", true, None::<&str>)?;
            let setup = MenuItem::with_id(app, "setup", "Connect Claude, backups…", true, None::<&str>)?;
            let auto = CheckMenuItem::with_id(app, "autostart", "Start with the computer", true, app.autolaunch().is_enabled().unwrap_or(false), None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit densho", true, None::<&str>)?;
            let sep = || PredefinedMenuItem::separator(app);
            let menu = Menu::with_items(app, &[&open, &browser, &setup, &sep()?, &auto, &sep()?, &quit])?;
            let auto2 = auto.clone();
            *app.state::<Densho>().menu.lock().unwrap() = Some(TrayTexts { open: open.clone(), browser: browser.clone(), setup: setup.clone(), auto: auto.clone(), quit: quit.clone() });
            TrayIconBuilder::with_id("densho")
                .icon(app.default_window_icon().cloned().expect("icon"))
                .tooltip("densho 伝書")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        show(tray.app_handle());
                    }
                })
                .on_menu_event(move |app, e| match e.id.as_ref() {
                    "open" => show(app),
                    "browser" => run_densho(app, &["open"], false, |_, _| {}),
                    "setup" => {
                        if let Some(b) = app.state::<Densho>().base.lock().unwrap().clone() { go(app, &format!("{b}/#setup")); }
                        show(app);
                    }
                    "autostart" => {
                        let al = app.autolaunch();
                        let on = al.is_enabled().unwrap_or(false);
                        let _ = if on { al.disable() } else { al.enable() };
                        let _ = auto2.set_checked(al.is_enabled().unwrap_or(!on));
                    }
                    "quit" => {
                        if let Some(c) = app.state::<Densho>().child.lock().unwrap().take() { let _ = c.kill(); }
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            // start densho; when it prints its sign-in link, open it in the window
            if !hidden { show(&h); }
            run_densho(&h, &["serve", "--no-open", "--print-link"], true, move |app, url| {
                if let Ok(u) = Url::parse(&url) {
                    *app.state::<Densho>().base.lock().unwrap() = Some(format!("{}://{}:{}", u.scheme(), u.host_str().unwrap_or("127.0.0.1"), u.port().unwrap_or(4747)));
                }
                go(app, &url);
            });
            Ok(())
        })
        .on_window_event(|w, e| {
            if let WindowEvent::CloseRequested { api, .. } = e {
                api.prevent_close();
                let _ = w.hide();
            }
        })
        .build(tauri::generate_context!())
        .expect("densho tray app")
        .run(|app, e| {
            if let RunEvent::ExitRequested { api, code, .. } = &e {
                // closing the last window must not quit: densho keeps running in the tray
                if code.is_none() { api.prevent_exit(); }
            }
            if let RunEvent::Exit = e {
                if let Some(c) = app.state::<Densho>().child.lock().unwrap().take() { let _ = c.kill(); }
            }
        });
}
