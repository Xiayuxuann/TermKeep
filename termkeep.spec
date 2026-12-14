# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller spec for building standalone Windows TermKeep.exe."""

from pathlib import Path
from PyInstaller.utils.hooks import collect_all

ROOT = Path(SPECPATH)

wv_datas, wv_binaries, wv_hidden = collect_all("webview")
pn_datas, pn_binaries, pn_hidden = collect_all("pythonnet")
clr_datas, clr_binaries, clr_hidden = collect_all("clr_loader")

datas = [
    (str(ROOT / "web"), "web"),
    (str(ROOT / "data"), "data"),
    (str(ROOT / "assets"), "assets"),
] + wv_datas + pn_datas + clr_datas

binaries = wv_binaries + pn_binaries + clr_binaries

hiddenimports = list(
    set(
        [
            "webview.platforms.edgechromium",
            "webview.platforms.winforms",
            "pystray._win32",
            "clr",
            "pythonnet",
        ]
        + wv_hidden
        + pn_hidden
        + clr_hidden
    )
)

a = Analysis(
    [str(ROOT / "run.py")],
    pathex=[str(ROOT)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter", "unittest", "pytest"],
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="TermKeep",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=False,
    icon=str(ROOT / "assets" / "icon.ico"),
)
