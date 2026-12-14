"""Native Windows Win32 global hotkeys, selection capture, clipboard & window helpers (ctypes)."""

from __future__ import annotations

import ctypes
import ctypes.wintypes as wt
import threading
import time
from typing import Callable

user32 = ctypes.windll.user32
kernel32 = ctypes.windll.kernel32

# Proper 64-bit pointer types for clipboard and SendInput APIs
kernel32.GlobalAlloc.argtypes = [wt.UINT, ctypes.c_size_t]
kernel32.GlobalAlloc.restype = wt.HGLOBAL
kernel32.GlobalLock.argtypes = [wt.HGLOBAL]
kernel32.GlobalLock.restype = ctypes.c_void_p
kernel32.GlobalUnlock.argtypes = [wt.HGLOBAL]
kernel32.GlobalUnlock.restype = wt.BOOL

user32.OpenClipboard.argtypes = [wt.HWND]
user32.OpenClipboard.restype = wt.BOOL
user32.CloseClipboard.argtypes = []
user32.CloseClipboard.restype = wt.BOOL
user32.EmptyClipboard.argtypes = []
user32.EmptyClipboard.restype = wt.BOOL
user32.GetClipboardData.argtypes = [wt.UINT]
user32.GetClipboardData.restype = wt.HANDLE
user32.SetClipboardData.argtypes = [wt.UINT, wt.HANDLE]
user32.SetClipboardData.restype = wt.HANDLE
user32.IsClipboardFormatAvailable.argtypes = [wt.UINT]
user32.IsClipboardFormatAvailable.restype = wt.BOOL
user32.GetClipboardSequenceNumber.argtypes = []
user32.GetClipboardSequenceNumber.restype = wt.DWORD

CF_UNICODETEXT = 13
GMEM_MOVEABLE = 0x0002

MOD_ALT = 0x0001
MOD_CONTROL = 0x0002
MOD_SHIFT = 0x0004
MOD_WIN = 0x0008
MOD_NOREPEAT = 0x4000

WM_HOTKEY = 0x0312
WM_QUIT = 0x0012

INPUT_KEYBOARD = 1
KEYEVENTF_KEYUP = 0x0002

VK_SHIFT = 0x10
VK_CONTROL = 0x11
VK_MENU = 0x12  # Alt
VK_LSHIFT = 0xA0
VK_RSHIFT = 0xA1
VK_LCONTROL = 0xA2
VK_RCONTROL = 0xA3
VK_LMENU = 0xA4
VK_RMENU = 0xA5
VK_C = 0x43

HWND_TOPMOST = -1
HWND_NOTOPMOST = -2
SWP_NOMOVE = 0x0002
SWP_NOSIZE = 0x0001
SWP_SHOWWINDOW = 0x0040
SW_RESTORE = 9
MONITOR_DEFAULTTONEAREST = 2

ULONG_PTR = ctypes.c_uint64 if ctypes.sizeof(ctypes.c_void_p) == 8 else ctypes.c_uint32


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wt.WORD),
        ("wScan", wt.WORD),
        ("dwFlags", wt.DWORD),
        ("time", wt.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class _INPUT_UNION(ctypes.Union):
    _fields_ = [("ki", KEYBDINPUT), ("_pad", ctypes.c_byte * 32)]


class INPUT(ctypes.Structure):
    _fields_ = [("type", wt.DWORD), ("u", _INPUT_UNION)]


class MONITORINFO(ctypes.Structure):
    _fields_ = [
        ("cbSize", wt.DWORD),
        ("rcMonitor", wt.RECT),
        ("rcWork", wt.RECT),
        ("dwFlags", wt.DWORD),
    ]


def _make_key_input(vk: int, key_up: bool = False) -> INPUT:
    flags = KEYEVENTF_KEYUP if key_up else 0
    inp = INPUT()
    inp.type = INPUT_KEYBOARD
    inp.u.ki = KEYBDINPUT(wVk=vk, wScan=0, dwFlags=flags, time=0, dwExtraInfo=0)
    return inp


def _send_inputs(inputs: list[INPUT]) -> None:
    arr = (INPUT * len(inputs))(*inputs)
    user32.SendInput(len(inputs), ctypes.byref(arr), ctypes.sizeof(INPUT))


def get_clipboard_text() -> str:
    """Safely read Unicode text from the Windows clipboard."""
    for _ in range(5):
        if user32.OpenClipboard(None):
            try:
                if not user32.IsClipboardFormatAvailable(CF_UNICODETEXT):
                    return ""
                handle = user32.GetClipboardData(CF_UNICODETEXT)
                if not handle:
                    return ""
                ptr = kernel32.GlobalLock(handle)
                if not ptr:
                    return ""
                try:
                    return ctypes.wstring_at(ptr)
                finally:
                    kernel32.GlobalUnlock(handle)
            finally:
                user32.CloseClipboard()
        time.sleep(0.02)
    return ""


def set_clipboard_text(text: str) -> bool:
    """Safely write Unicode text to the Windows clipboard."""
    encoded = (text + "\0").encode("utf-16-le")
    for _ in range(5):
        if user32.OpenClipboard(None):
            try:
                user32.EmptyClipboard()
                hmem = kernel32.GlobalAlloc(GMEM_MOVEABLE, len(encoded))
                if not hmem:
                    return False
                ptr = kernel32.GlobalLock(hmem)
                if not ptr:
                    return False
                try:
                    ctypes.memmove(ptr, encoded, len(encoded))
                finally:
                    kernel32.GlobalUnlock(hmem)
                user32.SetClipboardData(CF_UNICODETEXT, hmem)
                return True
            finally:
                user32.CloseClipboard()
        time.sleep(0.02)
    return False


def capture_selected_text(restore_clipboard: bool = True) -> str:
    """Capture currently highlighted text from any foreground Windows app via Ctrl+C."""
    previous_text = get_clipboard_text() if restore_clipboard else ""
    seq_before = user32.GetClipboardSequenceNumber()

    # Wait briefly for user to release Alt/Shift/Win modifiers from hotkey trigger
    deadline = time.monotonic() + 0.25
    while time.monotonic() < deadline:
        alt_down = (user32.GetAsyncKeyState(VK_MENU) & 0x8000) != 0
        shift_down = (user32.GetAsyncKeyState(VK_SHIFT) & 0x8000) != 0
        if not alt_down and not shift_down:
            break
        time.sleep(0.015)

    # Explicitly release modifiers and synthesize a clean Ctrl+C
    _send_inputs(
        [
            _make_key_input(VK_LMENU, key_up=True),
            _make_key_input(VK_RMENU, key_up=True),
            _make_key_input(VK_LSHIFT, key_up=True),
            _make_key_input(VK_RSHIFT, key_up=True),
            _make_key_input(VK_LCONTROL, key_up=False),
            _make_key_input(VK_C, key_up=False),
            _make_key_input(VK_C, key_up=True),
            _make_key_input(VK_LCONTROL, key_up=True),
        ]
    )

    captured = ""
    poll_until = time.monotonic() + 0.35
    while time.monotonic() < poll_until:
        if user32.GetClipboardSequenceNumber() != seq_before:
            time.sleep(0.025)
            captured = get_clipboard_text().strip()
            break
        time.sleep(0.015)

    if restore_clipboard and captured and previous_text and previous_text != captured:
        # Restore user's previous clipboard silently after capture
        set_clipboard_text(previous_text)

    return captured


def get_popup_position(win_width: int, win_height: int) -> tuple[int, int]:
    """Compute a smart screen position near the cursor, clamped inside monitor work area."""
    pt = wt.POINT()
    user32.GetCursorPos(ctypes.byref(pt))

    monitor = user32.MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST)
    mi = MONITORINFO()
    mi.cbSize = ctypes.sizeof(MONITORINFO)
    if monitor and user32.GetMonitorInfoW(monitor, ctypes.byref(mi)):
        left, top, right, bottom = mi.rcWork.left, mi.rcWork.top, mi.rcWork.right, mi.rcWork.bottom
    else:
        left, top = 0, 0
        right = user32.GetSystemMetrics(0)
        bottom = user32.GetSystemMetrics(1)

    margin = 16
    x = pt.x + 18
    y = pt.y + 18
    if x + win_width > right - margin:
        x = max(left + margin, pt.x - win_width - 18)
    if y + win_height > bottom - margin:
        y = max(top + margin, bottom - win_height - margin)
    x = max(left + margin, min(x, right - win_width - margin))
    y = max(top + margin, min(y, bottom - win_height - margin))
    return int(x), int(y)


def find_window_by_title(title: str) -> int:
    hwnd = user32.FindWindowW(None, title)
    return int(hwnd or 0)


def bring_window_to_front(hwnd: int, always_on_top: bool = True) -> None:
    if not hwnd:
        return
    user32.ShowWindow(hwnd, SW_RESTORE)
    z_order = HWND_TOPMOST if always_on_top else HWND_NOTOPMOST
    user32.SetWindowPos(hwnd, z_order, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW)
    # Windows foreground lock workaround: briefly attach thread input to foreground window
    fg = user32.GetForegroundWindow()
    if fg and fg != hwnd:
        fg_tid = user32.GetWindowThreadProcessId(fg, None)
        cur_tid = kernel32.GetCurrentThreadId()
        if fg_tid and fg_tid != cur_tid:
            user32.AttachThreadInput(fg_tid, cur_tid, True)
            user32.SetForegroundWindow(hwnd)
            user32.BringWindowToTop(hwnd)
            user32.AttachThreadInput(fg_tid, cur_tid, False)
            return
    user32.SetForegroundWindow(hwnd)


def set_window_topmost(hwnd: int, always_on_top: bool) -> None:
    if not hwnd:
        return
    z_order = HWND_TOPMOST if always_on_top else HWND_NOTOPMOST
    user32.SetWindowPos(hwnd, z_order, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE)


def parse_hotkey(shortcut: str) -> tuple[int, int]:
    """Parse shortcut string like 'Alt+Q' or 'Ctrl+Shift+T' into (modifiers, vk_code)."""
    parts = [p.strip().upper() for p in shortcut.split("+") if p.strip()]
    if not parts:
        raise ValueError("快捷键不能为空")

    mods = MOD_NOREPEAT
    key_part = parts[-1]
    for mod in parts[:-1]:
        if mod in ("ALT", "OPTION"):
            mods |= MOD_ALT
        elif mod in ("CTRL", "CONTROL"):
            mods |= MOD_CONTROL
        elif mod == "SHIFT":
            mods |= MOD_SHIFT
        elif mod in ("WIN", "SUPER", "META"):
            mods |= MOD_WIN
        else:
            raise ValueError(f"不支持的修饰键：{mod}")

    if mods == MOD_NOREPEAT:
        raise ValueError("全局快捷键必须包含至少一个修饰键（如 Alt、Ctrl 或 Shift）")

    if len(key_part) == 1 and ("A" <= key_part <= "Z" or "0" <= key_part <= "9"):
        vk = ord(key_part)
    elif key_part.startswith("F") and key_part[1:].isdigit() and 1 <= int(key_part[1:]) <= 12:
        vk = 0x70 + int(key_part[1:]) - 1
    elif key_part == "SPACE":
        vk = 0x20
    else:
        raise ValueError(f"不支持的按键：{key_part}")

    return mods, vk


class GlobalHotkeyManager:
    """Runs a clean Win32 RegisterHotKey message loop in a background thread."""

    def __init__(self) -> None:
        self._thread: threading.Thread | None = None
        self._thread_id: int = 0
        self._ready = threading.Event()
        self._bindings: dict[int, tuple[int, int, Callable[[], None], str]] = {}
        self._errors: dict[int, str] = {}

    def start(self, specs: dict[int, tuple[str, Callable[[], None]]]) -> dict[int, str]:
        self.stop()
        self._bindings.clear()
        self._errors.clear()
        self._ready.clear()

        for hk_id, (shortcut, callback) in specs.items():
            try:
                mods, vk = parse_hotkey(shortcut)
                self._bindings[hk_id] = (mods, vk, callback, shortcut)
            except ValueError as exc:
                self._errors[hk_id] = str(exc)

        self._thread = threading.Thread(target=self._run_loop, name="TermKeepHotkeyLoop", daemon=True)
        self._thread.start()
        self._ready.wait(timeout=2.0)
        return dict(self._errors)

    def _run_loop(self) -> None:
        self._thread_id = kernel32.GetCurrentThreadId()
        registered: list[int] = []

        for hk_id, (mods, vk, _cb, shortcut) in self._bindings.items():
            ok = user32.RegisterHotKey(None, hk_id, mods, vk)
            if ok:
                registered.append(hk_id)
            else:
                self._errors[hk_id] = f"快捷键 {shortcut} 注册失败（可能已被其他软件占用）"

        self._ready.set()

        msg = wt.MSG()
        while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            if msg.message == WM_HOTKEY:
                hk_id = int(msg.wParam)
                binding = self._bindings.get(hk_id)
                if binding:
                    cb = binding[2]
                    threading.Thread(target=cb, daemon=True).start()

        for hk_id in registered:
            user32.UnregisterHotKey(None, hk_id)

    def stop(self) -> None:
        if self._thread and self._thread.is_alive() and self._thread_id:
            user32.PostThreadMessageW(self._thread_id, WM_QUIT, 0, 0)
            self._thread.join(timeout=1.5)
        self._thread = None
        self._thread_id = 0
