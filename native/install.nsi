Unicode True
RequestExecutionLevel user
VIProductVersion "4.0.2.0"
VIAddVersionKey "ProductName" "Orbit Lite"
VIAddVersionKey "FileDescription" "Orbit Lite Setup"
VIAddVersionKey "ProductVersion" "4.0.2"
VIAddVersionKey "FileVersion" "4.0.2"
VIAddVersionKey "LegalCopyright" "Orbit"
Name "Orbit Lite"
OutFile "Orbita-Lite-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\OrbitaLite"
Icon "icon.ico"
SetCompressor /SOLID lzma
Section "Orbit Lite"
 SetOutPath "$INSTDIR"
 File /oname=Orbita-Lite.exe "target\x86_64-pc-windows-gnu\release\orbita-lite.exe"
 WriteUninstaller "$INSTDIR\Remover.exe"
 Delete "$SMPROGRAMS\Concord Sky Lite.lnk"
  Delete "$DESKTOP\Concord Sky Lite.lnk"
  CreateShortcut "$SMPROGRAMS\Orbit Lite.lnk" "$INSTDIR\Orbita-Lite.exe"
 CreateShortcut "$DESKTOP\Orbit Lite.lnk" "$INSTDIR\Orbita-Lite.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite" "DisplayName" "Orbit Lite"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite" "DisplayVersion" "4.0.2"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite" "UninstallString" '"$INSTDIR\Remover.exe"'
SectionEnd
Section "Uninstall"
 Delete "$SMPROGRAMS\Orbit Lite.lnk"
 Delete "$DESKTOP\Orbit Lite.lnk"
 Delete "$INSTDIR\Orbita-Lite.exe"
 Delete "$INSTDIR\Remover.exe"
 RMDir "$INSTDIR"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaLite"
SectionEnd
