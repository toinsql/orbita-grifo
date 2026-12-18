Unicode True
RequestExecutionLevel user
Name "Concord Sky Lite"
OutFile "Orbita-Lite-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\OrbitaLite"
Icon "icon.ico"
SetCompressor /SOLID lzma
Section "Concord Sky Lite"
 SetOutPath "$INSTDIR"
 File /oname=Orbita-Lite.exe "target\x86_64-pc-windows-gnu\release\orbita-lite.exe"
 WriteUninstaller "$INSTDIR\Remover.exe"
 CreateShortcut "$SMPROGRAMS\Concord Sky Lite.lnk" "$INSTDIR\Orbita-Lite.exe"
 CreateShortcut "$DESKTOP\Concord Sky Lite.lnk" "$INSTDIR\Orbita-Lite.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite" "DisplayName" "Concord Sky Lite"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite" "UninstallString" '"$INSTDIR\Remover.exe"'
SectionEnd
Section "Uninstall"
 Delete "$SMPROGRAMS\Concord Sky Lite.lnk"
 Delete "$DESKTOP\Concord Sky Lite.lnk"
 Delete "$INSTDIR\Orbita-Lite.exe"
 Delete "$INSTDIR\Remover.exe"
 RMDir "$INSTDIR"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite"
SectionEnd
