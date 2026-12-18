Unicode True
RequestExecutionLevel user
Name "Órbita"
OutFile "Orbita-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Orbita"
Icon "icon.ico"
UninstallIcon "icon.ico"
SetCompressor /SOLID lzma
SetCompressorDictSize 16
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
Section "Órbita"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "Orbita\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Órbita.lnk" "$INSTDIR\Orbita.exe"
  CreateShortcut "$DESKTOP\Órbita.lnk" "$INSTDIR\Orbita.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop" "DisplayName" "Órbita"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop" "DisplayIcon" "$INSTDIR\Orbita.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop" "DisplayVersion" "3.0.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\Órbita.lnk"
  Delete "$DESKTOP\Órbita.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\OrbitaDesktop"
  !include "files.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
