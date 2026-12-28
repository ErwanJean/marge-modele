; L'app s'appelait Palier. Sans ceci, Windows garderait les deux, avec deux icônes.
; L'adresse et la connexion restent : elles sont rangées sous l'identifiant de l'app, qui n'a pas changé.
!define ANCIENNE "Software\Microsoft\Windows\CurrentVersion\Uninstall\Palier"
!macro NSIS_HOOK_PREINSTALL
  Push $R0
  ReadRegStr $R0 HKCU "${ANCIENNE}" "InstallLocation"
  ${If} $R0 != ""
    ; Le chemin est noté entre guillemets.
    StrCpy $R0 $R0 -1 1
    ; « _?= » fait attendre la fin de la désinstallation, mais laisse le désinstalleur sur place.
    ExecWait '"$R0\uninstall.exe" /S _?=$R0'
    Delete "$R0\uninstall.exe"
    RMDir "$R0"
  ${EndIf}
  Pop $R0
!macroend
