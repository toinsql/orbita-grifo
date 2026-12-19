Unicode True
RequestExecutionLevel user
VIProductVersion "4.0.2.0"
VIAddVersionKey "ProductName" "Orbit"
VIAddVersionKey "FileDescription" "Orbit Setup"
VIAddVersionKey "ProductVersion" "4.0.2"
VIAddVersionKey "FileVersion" "4.0.2"
VIAddVersionKey "LegalCopyright" "Orbit"
Name "Orbit"
OutFile "Orbita-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Orbita"
Icon "icon.ico"
UninstallIcon "icon.ico"
SetCompressor /SOLID zlib
!include "MUI2.nsh"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Orbita.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"
Section "Orbit"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "Orbita\*"
  WriteRegStr HKCU "Software\Classes\concordsky" "" "URL:Orbit"
  WriteRegStr HKCU "Software\Classes\concordsky" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\concordsky\shell\open\command" "" '"$INSTDIR\Orbita.exe" "%1"'
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  Delete "$SMPROGRAMS\Concord Sky.lnk"
  Delete "$DESKTOP\Concord Sky.lnk"
  CreateShortcut "$SMPROGRAMS\Orbit.lnk" "$INSTDIR\Orbita.exe"
  CreateShortcut "$DESKTOP\Orbit.lnk" "$INSTDIR\Orbita.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop" "DisplayName" "Orbit"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop" "DisplayIcon" "$INSTDIR\Orbita.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop" "DisplayVersion" "4.0.2"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\Orbit.lnk"
  Delete "$DESKTOP\Orbit.lnk"
  ReadRegStr $0 HKCU "Software\Classes\concordsky\shell\open\command" ""
  StrCmp $0 '"$INSTDIR\Orbita.exe" "%1"' 0 +2
  DeleteRegKey HKCU "Software\Classes\concordsky"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop"
  !include "files.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
