//! All HWND, COM, tray and GDI ownership stays on this dedicated STA thread.
//! Producers replace one pending snapshot; user actions use a bounded queue.
use super::{Action, FocusTarget, Settings, View};
use crate::now_ms;
use serde_json::{Value, json};
use std::{
    cell::{BorrowMutError, Cell, Ref, RefCell, RefMut},
    ffi::c_void,
    io,
    mem::size_of,
    ptr::{null, null_mut},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicIsize, Ordering},
        mpsc::{self, SyncSender},
    },
    thread::{self, JoinHandle},
};
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
    Graphics::{Dwm::*, Gdi::*},
    System::{Com::*, LibraryLoader::GetModuleHandleW},
    UI::{Input::KeyboardAndMouse::EnableWindow, Shell::*, WindowsAndMessaging::*},
};

const WAKE: u32 = WM_APP + 31;
const STOP: u32 = WM_APP + 32;
const TRAY: u32 = WM_APP + 33;
const TIMER: usize = 71;
const LIST: usize = 201;
const OPEN: usize = 202;
const PRIVACY: usize = 203;
const NIN_KEYSELECT: u32 = NIN_SELECT | NINF_KEY;

#[derive(Default)]
struct Shared {
    pending: Mutex<Option<(Value, Settings)>>,
    hwnd: AtomicIsize,
    stopping: AtomicBool,
    error: Mutex<Option<String>>,
}

#[derive(Clone, Default)]
pub(super) struct Publisher {
    shared: Arc<Shared>,
}

impl Publisher {
    pub(super) fn status(&self) -> Value {
        json!({"available":true,"running":self.shared.hwnd.load(Ordering::Acquire) != 0,
            "error":self.shared.error.lock().unwrap().clone()})
    }
    pub(super) fn publish(&self, snapshot: Value, settings: Settings) {
        if self.shared.stopping.load(Ordering::Acquire) {
            return;
        }
        let notify = {
            let mut pending = self.shared.pending.lock().unwrap();
            let notify = pending.is_none();
            *pending = Some((snapshot, settings));
            notify
        };
        if notify {
            let hwnd = self.shared.hwnd.load(Ordering::Acquire) as HWND;
            if !hwnd.is_null() {
                unsafe {
                    PostMessageW(hwnd, WAKE, 0, 0);
                }
            }
        }
    }
}

pub(super) struct Runtime {
    shared: Arc<Shared>,
    ui: Option<JoinHandle<()>>,
    actions: Option<JoinHandle<()>>,
}

impl Runtime {
    pub(super) fn start(action: impl Fn(Action) + Send + 'static) -> io::Result<(Self, Publisher)> {
        let shared = Arc::new(Shared::default());
        let (sender, receiver) = mpsc::sync_channel(8);
        let actions = thread::Builder::new()
            .name("activity-actions".into())
            .spawn(move || {
                while let Ok(value) = receiver.recv() {
                    action(value);
                }
            })?;
        let context = shared.clone();
        let failures = shared.clone();
        let ui = thread::Builder::new()
            .name("activity-sta".into())
            .spawn(move || match Window::create(context, sender) {
                Ok(mut window) => {
                    // Native admission never waits for Explorer, COM or UI
                    // startup, and shutdown cannot miss a not-yet-made HWND.
                    if !window
                        .context
                        .borrow()
                        .shared
                        .stopping
                        .load(Ordering::Acquire)
                    {
                        window.refresh();
                        window.run();
                    }
                }
                Err(error) => {
                    *failures.error.lock().unwrap() =
                        Some(format!("Activity window unavailable: {}", error.kind()));
                }
            })?;
        Ok((
            Self {
                shared: shared.clone(),
                ui: Some(ui),
                actions: Some(actions),
            },
            Publisher { shared },
        ))
    }

    pub(super) fn stop(&mut self) {
        self.shared.stopping.store(true, Ordering::Release);
        let hwnd = self.shared.hwnd.load(Ordering::Acquire) as HWND;
        if !hwnd.is_null() {
            unsafe {
                PostMessageW(hwnd, STOP, 0, 0);
            }
        }
        if let Some(ui) = self.ui.take() {
            let _ = ui.join();
        }
        if let Some(actions) = self.actions.take() {
            let _ = actions.join();
        }
    }
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(Some(0)).collect()
}

struct Context {
    shared: Arc<Shared>,
    actions: SyncSender<Action>,
    snapshot: Value,
    settings: Settings,
    view: View,
    selection: Option<FocusTarget>,
    hwnd: HWND,
    list: HWND,
    summary: HWND,
    open: HWND,
    private: HWND,
    icon: HICON,
    tray_added: bool,
    taskbar_created: u32,
    shown: bool,
    open_requested: bool,
}

struct Window {
    context: Box<ContextSlot>,
    class: Vec<u16>,
    com: bool,
}

struct ContextSlot {
    context: RefCell<Context>,
    deferred: Cell<bool>,
    recreate: Cell<bool>,
    taskbar_created: u32,
}
impl ContextSlot {
    fn borrow(&self) -> Ref<'_, Context> {
        self.context.borrow()
    }
    fn borrow_mut(&self) -> RefMut<'_, Context> {
        self.context.borrow_mut()
    }
    fn try_borrow_mut(&self) -> Result<RefMut<'_, Context>, BorrowMutError> {
        self.context.try_borrow_mut()
    }
    fn get_mut(&mut self) -> &mut Context {
        self.context.get_mut()
    }
}
struct DispatchGuard<'a> {
    slot: &'a ContextSlot,
    hwnd: HWND,
}
impl Drop for DispatchGuard<'_> {
    fn drop(&mut self) {
        unsafe {
            if self.slot.recreate.replace(false) {
                PostMessageW(self.hwnd, self.slot.taskbar_created, 0, 0);
            }
            if self.slot.deferred.replace(false) {
                PostMessageW(self.hwnd, WAKE, 0, 0);
            }
        }
    }
}

impl Window {
    fn refresh(&self) {
        let _dispatch = DispatchGuard {
            slot: &self.context,
            hwnd: self.context.borrow().hwnd,
        };
        self.context.borrow_mut().update();
    }
    fn create(shared: Arc<Shared>, actions: SyncSender<Action>) -> io::Result<Self> {
        unsafe {
            let hr = CoInitializeEx(null(), COINIT_APARTMENTTHREADED as u32);
            if hr < 0 {
                return Err(io::Error::other(format!(
                    "activity STA initialization failed: {hr:#x}"
                )));
            }
            let class = wide(&format!("ConstellationActivity-{}", std::process::id()));
            let icon = constellation_icon();
            let instance = GetModuleHandleW(null());
            let wc = WNDCLASSW {
                lpfnWndProc: Some(window_proc),
                hInstance: instance,
                lpszClassName: class.as_ptr(),
                hIcon: icon,
                hCursor: LoadCursorW(null_mut(), IDC_ARROW),
                hbrBackground: (COLOR_WINDOW + 1) as HBRUSH,
                ..Default::default()
            };
            if RegisterClassW(&wc) == 0 {
                if !icon.is_null() {
                    DestroyIcon(icon);
                }
                CoUninitialize();
                return Err(io::Error::last_os_error());
            }
            let taskbar_created = RegisterWindowMessageW(wide("TaskbarCreated").as_ptr());
            let mut window = Self {
                context: Box::new(ContextSlot {
                    deferred: Cell::new(false),
                    recreate: Cell::new(false),
                    taskbar_created,
                    context: RefCell::new(Context {
                        shared,
                        actions,
                        snapshot: json!({}),
                        settings: Settings {
                            enabled: false,
                            tray: false,
                            private: true,
                        },
                        view: View::default(),
                        selection: None,
                        hwnd: null_mut(),
                        list: null_mut(),
                        summary: null_mut(),
                        open: null_mut(),
                        private: null_mut(),
                        icon,
                        tray_added: false,
                        taskbar_created,
                        shown: false,
                        open_requested: false,
                    }),
                }),
                class,
                com: true,
            };
            let pointer: *mut ContextSlot = &mut *window.context;
            let hwnd = CreateWindowExW(
                WS_EX_APPWINDOW,
                window.class.as_ptr(),
                wide("Constellation Agent Activity").as_ptr(),
                WS_OVERLAPPEDWINDOW,
                CW_USEDEFAULT,
                CW_USEDEFAULT,
                840,
                500,
                null_mut(),
                null_mut(),
                instance,
                pointer.cast(),
            );
            if hwnd.is_null() {
                return Err(io::Error::last_os_error());
            }
            {
                let mut context = window.context.borrow_mut();
                context.hwnd = hwnd;
                context.summary =
                    child(hwnd, "STATIC", "Waiting for observed agent activity", 0, 0);
                context.list = child(
                    hwnd,
                    "LISTBOX",
                    "",
                    WS_BORDER
                        | WS_VSCROLL
                        | WS_TABSTOP
                        | LBS_NOTIFY as u32
                        | LBS_NOINTEGRALHEIGHT as u32,
                    LIST,
                );
                context.open = child(
                    hwnd,
                    "BUTTON",
                    "Open selected conversation",
                    WS_TABSTOP,
                    OPEN,
                );
                context.private = child(hwnd, "BUTTON", "Privacy: on", WS_TABSTOP, PRIVACY);
                if [context.summary, context.list, context.open, context.private]
                    .iter()
                    .any(|h| h.is_null())
                {
                    return Err(io::Error::last_os_error());
                }
                context.layout();
                context.configure_dwm();
                context.shared.hwnd.store(hwnd as isize, Ordering::Release);
                EnableWindow(context.open, 0);
            }
            // No call to SetForegroundWindow here. The first actual snapshot
            // decides whether the taskbar window is enabled and shows it with
            // SW_SHOWMINNOACTIVE, preserving the owner's foreground activity.
            Ok(window)
        }
    }

    fn run(&mut self) {
        unsafe {
            let mut message = MSG::default();
            while GetMessageW(&mut message, null_mut(), 0, 0) > 0 {
                let hwnd = self.context.borrow().hwnd;
                if IsDialogMessageW(hwnd, &message) == 0 {
                    TranslateMessage(&message);
                    DispatchMessageW(&message);
                }
            }
        }
    }
}

impl Drop for Window {
    fn drop(&mut self) {
        // DestroyWindow synchronously re-enters the window procedure. Clear
        // its context pointer first; destruction cannot borrow this RefCell.
        let context = self.context.get_mut();
        context.shared.hwnd.store(0, Ordering::Release);
        unsafe {
            context.remove_tray();
            if !context.hwnd.is_null() {
                SetWindowLongPtrW(context.hwnd, GWLP_USERDATA, 0);
                DestroyWindow(context.hwnd);
            }
            if !context.icon.is_null() {
                DestroyIcon(context.icon);
            }
            UnregisterClassW(self.class.as_ptr(), GetModuleHandleW(null()));
            if self.com {
                CoUninitialize();
            }
        }
    }
}

unsafe fn child(parent: HWND, class: &str, label: &str, style: u32, id: usize) -> HWND {
    unsafe {
        let hwnd = CreateWindowExW(
            0,
            wide(class).as_ptr(),
            wide(label).as_ptr(),
            WS_CHILD | WS_VISIBLE | style,
            0,
            0,
            1,
            1,
            parent,
            id as HMENU,
            GetModuleHandleW(null()),
            null(),
        );
        SendMessageW(
            hwnd,
            WM_SETFONT,
            GetStockObject(DEFAULT_GUI_FONT) as usize,
            0,
        );
        hwnd
    }
}

impl Context {
    fn layout(&self) {
        unsafe {
            let mut area = RECT::default();
            GetClientRect(self.hwnd, &mut area);
            let width = (area.right - 24).max(100);
            let height = (area.bottom - 92).max(40);
            MoveWindow(self.summary, 12, 12, width, 24, 1);
            MoveWindow(self.list, 12, 40, width, height, 1);
            MoveWindow(self.open, 12, area.bottom - 42, 245, 30, 1);
            MoveWindow(self.private, 270, area.bottom - 42, 130, 30, 1);
        }
    }

    fn configure_dwm(&self) {
        unsafe {
            let enabled: i32 = 1;
            for attribute in [DWMWA_FORCE_ICONIC_REPRESENTATION, DWMWA_HAS_ICONIC_BITMAP] {
                DwmSetWindowAttribute(
                    self.hwnd,
                    attribute as u32,
                    (&enabled as *const i32).cast(),
                    size_of::<i32>() as u32,
                );
            }
        }
    }

    fn update(&mut self) {
        let pending = self.shared.pending.lock().unwrap().take();
        if let Some((snapshot, settings)) = pending {
            self.snapshot = snapshot;
            self.settings = settings;
        }
        self.view = View::from_snapshot(&self.snapshot, &self.settings, now_ms());
        let selected = self
            .selection
            .as_ref()
            .and_then(|target| self.view.rows.iter().position(|row| &row.target == target));
        if selected.is_none() {
            self.selection = None;
        }
        unsafe {
            SendMessageW(self.list, WM_SETREDRAW, 0, 0);
            SendMessageW(self.list, LB_RESETCONTENT, 0, 0);
            for row in &self.view.rows {
                SendMessageW(
                    self.list,
                    LB_ADDSTRING,
                    0,
                    wide(&row.label()).as_ptr() as isize,
                );
            }
            SendMessageW(self.list, LB_SETCURSEL, selected.unwrap_or(usize::MAX), 0);
            SendMessageW(self.list, WM_SETREDRAW, 1, 0);
            InvalidateRect(self.list, null(), 1);
            EnableWindow(
                self.open,
                i32::from(selected.is_some_and(|i| self.view.rows[i].focusable)),
            );
            let summary = self.snapshot["activityError"].as_str().map_or_else(
                || self.view.summary(),
                |error| format!("{} | {error}", self.view.summary()),
            );
            SetWindowTextW(self.summary, wide(&summary).as_ptr());
            SetWindowTextW(self.hwnd, wide(&self.view.summary()).as_ptr());
            SetWindowTextW(
                self.private,
                wide(if self.settings.private {
                    "Privacy: on"
                } else {
                    "Privacy: off"
                })
                .as_ptr(),
            );
            if self.settings.enabled && !self.shown {
                ShowWindow(self.hwnd, SW_SHOWMINNOACTIVE);
                self.shown = true;
            }
            if !self.settings.enabled && self.shown {
                ShowWindow(self.hwnd, SW_HIDE);
                self.shown = false;
            }
            if self.settings.enabled && self.open_requested {
                ShowWindow(self.hwnd, SW_RESTORE);
                SetForegroundWindow(self.hwnd);
                self.open_requested = false;
            }
            // ShowWindow may synchronously send WM_SIZE while this context is
            // borrowed. Apply the final client bounds after that reentrant call.
            self.layout();
            KillTimer(self.hwnd, TIMER);
            if let Some(deadline) = self.view.next_deadline {
                SetTimer(
                    self.hwnd,
                    TIMER,
                    deadline.saturating_sub(now_ms()).clamp(1, u32::MAX as u64) as u32,
                    None,
                );
            }
            self.update_tray();
            DwmInvalidateIconicBitmaps(self.hwnd);
        }
    }

    fn select(&mut self) {
        let index = unsafe { SendMessageW(self.list, LB_GETCURSEL, 0, 0) };
        self.selection = usize::try_from(index)
            .ok()
            .and_then(|i| self.view.rows.get(i))
            .map(|row| row.target.clone());
        let enabled = self.selection.as_ref().is_some_and(|target| {
            self.view
                .rows
                .iter()
                .any(|row| &row.target == target && row.focusable)
        });
        unsafe {
            EnableWindow(self.open, i32::from(enabled));
        }
    }

    fn focus(&self) {
        if let Some(target) = self.selection.as_ref().filter(|target| {
            self.view
                .rows
                .iter()
                .any(|row| &row.target == *target && row.focusable)
        }) && self
            .actions
            .try_send(Action::Focus(target.clone()))
            .is_err()
        {
            unsafe {
                SetWindowTextW(
                    self.summary,
                    wide("Action queue busy. Select the conversation and try again.").as_ptr(),
                );
            }
        }
    }

    fn change_settings(&self, patch: Value) {
        if self.actions.try_send(Action::Settings(patch)).is_err() {
            unsafe {
                SetWindowTextW(
                    self.summary,
                    wide("Settings were not changed; the action queue is busy.").as_ptr(),
                );
            }
        }
    }

    unsafe fn tray_data(&self) -> NOTIFYICONDATAW {
        let mut data = NOTIFYICONDATAW {
            cbSize: size_of::<NOTIFYICONDATAW>() as u32,
            hWnd: self.hwnd,
            uID: 1,
            uFlags: NIF_ICON | NIF_MESSAGE | NIF_TIP | NIF_SHOWTIP,
            uCallbackMessage: TRAY,
            hIcon: self.icon,
            ..Default::default()
        };
        let tip = wide(&self.view.summary());
        let count = (tip.len() - 1).min(data.szTip.len() - 1);
        data.szTip[..count].copy_from_slice(&tip[..count]);
        data
    }

    unsafe fn update_tray(&mut self) {
        unsafe {
            if !self.settings.tray {
                self.remove_tray();
                return;
            }
            let mut data = self.tray_data();
            if self.tray_added {
                Shell_NotifyIconW(NIM_MODIFY, &data);
            } else if Shell_NotifyIconW(NIM_ADD, &data) != 0 {
                self.tray_added = true;
                data.Anonymous.uVersion = NOTIFYICON_VERSION_4;
                Shell_NotifyIconW(NIM_SETVERSION, &data);
            }
        }
    }

    unsafe fn remove_tray(&mut self) {
        if self.tray_added {
            unsafe {
                Shell_NotifyIconW(NIM_DELETE, &self.tray_data());
            }
            self.tray_added = false;
        }
    }

    fn show(&mut self) {
        if !self.settings.enabled {
            self.open_requested = true;
            self.change_settings(json!({"enabled":true}));
            return;
        }
        // This is called only by an explicit tray click/menu action.
        unsafe {
            ShowWindow(self.hwnd, SW_RESTORE);
            self.layout();
            SetForegroundWindow(self.hwnd);
        }
    }

    fn menu(&mut self) {
        unsafe {
            let menu = CreatePopupMenu();
            if menu.is_null() {
                return;
            }
            AppendMenuW(
                menu,
                MF_STRING,
                1,
                wide("Open Agent Activity Center").as_ptr(),
            );
            AppendMenuW(
                menu,
                MF_STRING | if self.settings.private { MF_CHECKED } else { 0 },
                2,
                wide("Privacy mode").as_ptr(),
            );
            AppendMenuW(menu, MF_STRING, 3, wide("Hide taskbar window").as_ptr());
            let mut point = POINT::default();
            GetCursorPos(&mut point);
            SetForegroundWindow(self.hwnd);
            let command = TrackPopupMenu(
                menu,
                TPM_RETURNCMD | TPM_RIGHTBUTTON,
                point.x,
                point.y,
                0,
                self.hwnd,
                null(),
            );
            DestroyMenu(menu);
            match command {
                1 => self.show(),
                2 => self.change_settings(json!({"private":!self.settings.private})),
                3 => self.change_settings(json!({"enabled":false})),
                _ => {}
            }
            PostMessageW(self.hwnd, WM_NULL, 0, 0);
        }
    }

    fn thumbnail(&self, width: i32, height: i32, preview: bool) {
        let Some(bitmap) = Bitmap::new(width.clamp(1, 1200), height.clamp(1, 800), &self.view)
        else {
            return;
        };
        unsafe {
            if preview {
                DwmSetIconicLivePreviewBitmap(self.hwnd, bitmap.bitmap, null(), 0);
            } else {
                DwmSetIconicThumbnail(self.hwnd, bitmap.bitmap, 0);
            }
        }
    }
}

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    unsafe {
        if message == WM_NCCREATE {
            let create = &*(lparam as *const CREATESTRUCTW);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, create.lpCreateParams as isize);
        }
        if message == WM_NCDESTROY {
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            return DefWindowProcW(hwnd, message, wparam, lparam);
        }
        if message == STOP {
            EndMenu();
            PostQuitMessage(0);
            return 0;
        }
        if message == WM_CLOSE {
            ShowWindow(hwnd, SW_MINIMIZE);
            return 0;
        }
        if message == WM_DESTROY {
            PostQuitMessage(0);
            return 0;
        }
        let pointer = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *const ContextSlot;
        if pointer.is_null() {
            return DefWindowProcW(hwnd, message, wparam, lparam);
        }
        let Ok(mut context) = (*pointer).try_borrow_mut() else {
            if message == (*pointer).taskbar_created {
                (*pointer).recreate.set(true);
            }
            if matches!(
                message,
                WAKE | WM_TIMER
                    | WM_SIZE
                    | WM_POWERBROADCAST
                    | WM_DWMCOMPOSITIONCHANGED
                    | WM_DWMSENDICONICTHUMBNAIL
                    | WM_DWMSENDICONICLIVEPREVIEWBITMAP
            ) {
                (*pointer).deferred.set(true);
            }
            return DefWindowProcW(hwnd, message, wparam, lparam);
        };
        let _dispatch = DispatchGuard {
            slot: &*pointer,
            hwnd,
        };
        if context.taskbar_created != 0 && message == context.taskbar_created {
            context.tray_added = false;
            context.update_tray();
            context.configure_dwm();
            DwmInvalidateIconicBitmaps(hwnd);
            return 0;
        }
        match message {
            WAKE => {
                context.update();
                0
            }
            WM_SIZE => {
                context.layout();
                0
            }
            WM_GETMINMAXINFO => {
                let limits = &mut *(lparam as *mut MINMAXINFO);
                limits.ptMinTrackSize = POINT { x: 520, y: 260 };
                0
            }
            WM_TIMER if wparam == TIMER => {
                KillTimer(hwnd, TIMER);
                context.update();
                0
            }
            WM_POWERBROADCAST => {
                context.update();
                1
            }
            WM_DWMCOMPOSITIONCHANGED => {
                context.configure_dwm();
                DwmInvalidateIconicBitmaps(hwnd);
                0
            }
            WM_DWMSENDICONICTHUMBNAIL => {
                context.thumbnail(
                    ((lparam >> 16) & 0xffff) as i32,
                    (lparam & 0xffff) as i32,
                    false,
                );
                0
            }
            WM_DWMSENDICONICLIVEPREVIEWBITMAP => {
                context.thumbnail(840, 500, true);
                0
            }
            WM_COMMAND => {
                let id = wparam & 0xffff;
                let code = (wparam >> 16) & 0xffff;
                if id == LIST {
                    context.select();
                    if code == LBN_DBLCLK as usize {
                        context.focus();
                    }
                } else if id == OPEN {
                    context.focus();
                } else if id == PRIVACY {
                    context.change_settings(json!({"private":!context.settings.private}));
                }
                0
            }
            TRAY => {
                match lparam as u32 & 0xffff {
                    NIN_SELECT | NIN_KEYSELECT | WM_LBUTTONUP => context.show(),
                    WM_CONTEXTMENU | WM_RBUTTONUP => context.menu(),
                    _ => {}
                }
                0
            }
            _ => DefWindowProcW(hwnd, message, wparam, lparam),
        }
    }
}

struct Bitmap {
    bitmap: HBITMAP,
    dc: HDC,
    old: HGDIOBJ,
}

impl Bitmap {
    fn new(width: i32, height: i32, view: &View) -> Option<Self> {
        unsafe {
            #[cfg(test)]
            let trace = {
                static RENDERS: std::sync::atomic::AtomicUsize =
                    std::sync::atomic::AtomicUsize::new(0);
                RENDERS.fetch_add(1, Ordering::Relaxed) < 2
            };
            #[cfg(test)]
            if trace {
                trace_gdi("before CreateCompatibleDC");
            }
            let dc = CreateCompatibleDC(null_mut());
            if dc.is_null() {
                return None;
            }
            let info = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: width,
                    biHeight: -height,
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB,
                    ..Default::default()
                },
                ..Default::default()
            };
            let mut bits: *mut c_void = null_mut();
            let bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
            if bitmap.is_null() {
                DeleteDC(dc);
                return None;
            }
            #[cfg(test)]
            if trace {
                trace_gdi("after memory DC and DIB creation");
            }
            let old = SelectObject(dc, bitmap);
            // This fresh DIB has no pending drawing. Initialize its exact
            // opaque BGRA background directly, avoiding a per-render brush
            // allocation and Windows' persistent solid-brush cache entry.
            std::slice::from_raw_parts_mut(bits.cast::<u32>(), (width * height) as usize)
                .fill(0xff15_1c24);
            #[cfg(test)]
            if trace {
                trace_gdi("after direct background fill");
            }
            SetTextColor(dc, 0x00f3f5fb);
            SetBkMode(dc, TRANSPARENT as i32);
            let font = SelectObject(dc, GetStockObject(DEFAULT_GUI_FONT));
            let title = wide(&format!("CONSTELLATION  |  {} agents", view.rows.len()));
            TextOutW(dc, 12, 10, title.as_ptr(), (title.len() - 1) as i32);
            let room = ((height - 64).max(0) / 22) as usize;
            for (index, row) in view.rows.iter().take(room).enumerate() {
                SetTextColor(
                    dc,
                    if row.attention {
                        0x0077c5ff
                    } else {
                        0x00d7e4db
                    },
                );
                let mut area = RECT {
                    left: 12,
                    top: 40 + index as i32 * 22,
                    right: width - 12,
                    bottom: 62 + index as i32 * 22,
                };
                let value = wide(&row.label());
                DrawTextW(
                    dc,
                    value.as_ptr(),
                    (value.len() - 1) as i32,
                    &mut area,
                    DT_SINGLELINE | DT_END_ELLIPSIS | DT_NOPREFIX,
                );
            }
            let footer = wide(&format!(
                "{} need attention · Open to view all agents",
                view.attention
            ));
            TextOutW(
                dc,
                12,
                height - 22,
                footer.as_ptr(),
                (footer.len() - 1) as i32,
            );
            SelectObject(dc, font);
            // CreateDIBSection requires all batched GDI drawing to finish before
            // its pixel memory is accessed directly (including alpha repair).
            GdiFlush();
            #[cfg(test)]
            if trace {
                trace_gdi("after text drawing and GdiFlush");
            }
            // GDI text drawing does not maintain alpha; DWM requires an opaque
            // premultiplied bitmap. Set alpha after every drawing operation.
            for pixel in
                std::slice::from_raw_parts_mut(bits.cast::<u32>(), (width * height) as usize)
            {
                *pixel |= 0xff00_0000;
            }
            Some(Self { bitmap, dc, old })
        }
    }
}

impl Drop for Bitmap {
    fn drop(&mut self) {
        unsafe {
            let previous = SelectObject(self.dc, self.old);
            let bitmap_released = DeleteObject(self.bitmap);
            let dc_released = DeleteDC(self.dc);
            debug_assert_eq!(previous, self.bitmap, "thumbnail bitmap was not deselected");
            debug_assert_ne!(bitmap_released, 0, "thumbnail bitmap was not released");
            debug_assert_ne!(dc_released, 0, "thumbnail memory DC was not released");
        }
    }
}

#[cfg(test)]
fn trace_gdi(stage: &str) {
    use windows_sys::Win32::System::Threading::{
        GR_GDIOBJECTS, GetCurrentProcess, GetGuiResources,
    };
    let count = unsafe { GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS) };
    eprintln!("thumbnail GDI: {stage}: {count}");
}

unsafe fn constellation_icon() -> HICON {
    unsafe {
        // Original five-node constellation, generated locally; no borrowed
        // application icon or external bitmap asset is embedded.
        let info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: 32,
                biHeight: -32,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut bits: *mut c_void = null_mut();
        let color = CreateDIBSection(null_mut(), &info, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
        if color.is_null() {
            return null_mut();
        }
        let pixels = std::slice::from_raw_parts_mut(bits.cast::<u32>(), 1024);
        pixels.fill(0);
        let nodes: [(i32, i32); 5] = [(6, 21), (12, 7), (18, 17), (26, 5), (25, 26)];
        for pair in nodes.windows(2) {
            let (x0, y0) = pair[0];
            let (x1, y1) = pair[1];
            let steps = (x1 - x0).abs().max((y1 - y0).abs());
            for step in 0..=steps {
                let x = x0 + (x1 - x0) * step / steps;
                let y = y0 + (y1 - y0) * step / steps;
                pixels[(y * 32 + x) as usize] = 0xff62bfe8;
            }
        }
        for (cx, cy) in nodes {
            for y in cy - 2..=cy + 2 {
                for x in cx - 2..=cx + 2 {
                    if (x - cx) * (x - cx) + (y - cy) * (y - cy) <= 5 {
                        pixels[(y * 32 + x) as usize] = 0xffa9e8ff;
                    }
                }
            }
        }
        let mask = CreateBitmap(32, 32, 1, 1, null());
        let icon = if mask.is_null() {
            null_mut()
        } else {
            CreateIconIndirect(&ICONINFO {
                fIcon: 1,
                hbmMask: mask,
                hbmColor: color,
                ..Default::default()
            })
        };
        DeleteObject(color);
        if !mask.is_null() {
            DeleteObject(mask);
        }
        icon
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows_sys::Win32::System::Threading::{
        GR_GDIOBJECTS, GetCurrentProcess, GetGuiResources,
    };

    #[test]
    fn real_window_keeps_exact_selection_all_rows_and_releases_gdi_resources() {
        let shared = Arc::new(Shared::default());
        let (sender, receiver) = mpsc::sync_channel(8);
        let window = Window::create(shared.clone(), sender).unwrap();
        let row = |id: &str, document: &str| json!({"browser":"chrome","profileId":"private","sessionId":id,"documentId":document,"runId":"run","url":"https://chatgpt.com/c/test","title":"secret","status":"error","observedAt":now_ms(),"connected":true});
        shared
            .pending
            .lock()
            .unwrap()
            .replace((json!({"sessions":[row("one","doc")]}), Settings::default()));
        {
            let mut c = window.context.borrow_mut();
            c.update();
            unsafe {
                SendMessageW(c.list, LB_SETCURSEL, 0, 0);
            }
            c.select();
            c.focus();
        }
        assert!(
            matches!(receiver.recv().unwrap(),Action::Focus(target) if target.session_id=="one" && target.document_id=="doc")
        );
        let publisher = Publisher {
            shared: shared.clone(),
        };
        for n in 0..200 {
            publisher.publish(
                json!({"sessions":[row("one",&format!("replacement{n}"))]}),
                Settings::default(),
            );
        }
        let mut pending_messages = 0;
        unsafe {
            let mut message = MSG::default();
            while PeekMessageW(
                &mut message,
                window.context.borrow().hwnd,
                WAKE,
                WAKE,
                PM_REMOVE,
            ) != 0
            {
                pending_messages += 1;
            }
        }
        assert_eq!(
            pending_messages, 1,
            "snapshot burst must coalesce to one wakeup"
        );
        {
            let mut c = window.context.borrow_mut();
            c.update();
            assert!(c.selection.is_none());
            c.focus();
            assert!(receiver.try_recv().is_err());
        }
        shared.pending.lock().unwrap().replace((json!({"sessions":(0..128).map(|index| row(&format!("agent-{index}"),&format!("doc-{index}"))).collect::<Vec<_>>()}),Settings::default()));
        {
            let mut c = window.context.borrow_mut();
            c.update();
            assert_eq!(unsafe { SendMessageW(c.list, LB_GETCOUNT, 0, 0) }, 128);
        }
        // Native restores and layout changes can synchronously deliver WM_SIZE
        // while the outer handler owns the context. Both restore paths must
        // still fit the list to the final client area.
        for open_from_tray in [true, false] {
            let mut c = window.context.borrow_mut();
            unsafe {
                SetWindowPos(
                    c.hwnd,
                    null_mut(),
                    0,
                    0,
                    if open_from_tray { 960 } else { 840 },
                    560,
                    SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
            if open_from_tray {
                c.show();
            } else {
                c.open_requested = true;
                c.update();
            }
            let mut area = RECT::default();
            let mut list = RECT::default();
            unsafe {
                GetClientRect(c.hwnd, &mut area);
                GetWindowRect(c.list, &mut list);
            }
            assert_eq!(list.right - list.left, (area.right - 24).max(100));
            assert_eq!(list.bottom - list.top, (area.bottom - 92).max(40));
        }
        // A modal native menu can dispatch messages while the outer handler
        // owns the context. Preserve its wake until that outer borrow ends.
        let hwnd = window.context.borrow().hwnd;
        {
            let _dispatch = DispatchGuard {
                slot: &window.context,
                hwnd,
            };
            let _held = window.context.borrow_mut();
            unsafe {
                SendMessageW(hwnd, WAKE, 0, 0);
            }
            assert!(window.context.deferred.get());
        }
        unsafe {
            let mut message = MSG::default();
            assert_ne!(PeekMessageW(&mut message, hwnd, WAKE, WAKE, PM_REMOVE), 0);
            DispatchMessageW(&message);
        }
        let before = unsafe { GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS) };
        for iteration in 0..41 {
            let bitmap = Bitmap::new(320, 220, &window.context.borrow().view).unwrap();
            let owned_bitmap = bitmap.bitmap;
            let owned_dc = bitmap.dc;
            unsafe {
                let mut dib = DIBSECTION::default();
                assert_ne!(
                    GetObjectW(
                        owned_bitmap,
                        size_of::<DIBSECTION>() as i32,
                        (&mut dib as *mut DIBSECTION).cast(),
                    ),
                    0,
                    "allocated bitmap must expose its DIB"
                );
                assert_eq!(*dib.dsBm.bmBits.cast::<u32>(), 0xff15_1c24);
                assert_ne!(
                    GetMapMode(owned_dc),
                    0,
                    "allocated memory DC must be usable"
                );
            }
            drop(bitmap);
            unsafe {
                GdiFlush();
                // GetObjectType can still report a type after deletion and is
                // not a reliable liveness test for a deleted GDI handle. Probe
                // operations that require the actual bitmap/DC instead.
                let mut dib = DIBSECTION::default();
                assert_eq!(
                    GetObjectW(
                        owned_bitmap,
                        size_of::<DIBSECTION>() as i32,
                        (&mut dib as *mut DIBSECTION).cast(),
                    ),
                    0,
                    "released bitmap still exposes a DIB"
                );
                assert_eq!(
                    GetMapMode(owned_dc),
                    0,
                    "released memory DC is still usable"
                );
            }
            if iteration < 3 || iteration == 40 {
                trace_gdi(&format!(
                    "after render {iteration} released all owned handles"
                ));
            }
        }
        let after = unsafe { GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS) };
        assert!(
            after <= before + 1,
            "leaked GDI objects: {before} -> {after}"
        );
        {
            let mut c = window.context.borrow_mut();
            c.tray_added = false;
            unsafe {
                c.update_tray();
            }
            c.configure_dwm();
        }
        // Drop exercises nested synchronous WM_NCDESTROY without RefCell panic.
        drop(window);
        assert_eq!(shared.hwnd.load(Ordering::Acquire), 0);
        // A shutdown requested before HWND creation must still join both
        // workers; the window never owns an independent lifetime lease.
        let (mut runtime, _) = Runtime::start(|_| {}).unwrap();
        runtime.stop();
    }
}
