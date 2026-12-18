Unicode True
RequestExecutionLevel user
Name "Órbita Lite"
OutFile "Orbita-Lite-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\OrbitaLite"
Icon "icon.ico"
SetCompressor /SOLID lzma
Section "Órbita Lite"
 SetOutPath "$INSTDIR"
 File /oname=Orbita-Lite.exe "target\x86_64-pc-windows-gnu\release\orbita-lite.exe"
 WriteUninstaller "$INSTDIR\Remover.exe"
 CreateShortcut "$SMPROGRAMS\Órbita Lite.lnk" "$INSTDIR\Orbita-Lite.exe"
 CreateShortcut "$DESKTOP\Órbita Lite.lnk" "$INSTDIR\Orbita-Lite.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite" "DisplayName" "Órbita Lite"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite" "UninstallString" '"$INSTDIR\Remover.exe"'
SectionEnd
Section "Uninstall"
 Delete "$SMPROGRAMS\Órbita Lite.lnk"
 Delete "$DESKTOP\Órbita Lite.lnk"
 Delete "$INSTDIR\Orbita-Lite.exe"
 Delete "$INSTDIR\Remover.exe"
 RMDir "$INSTDIR"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite"
SectionEnd
