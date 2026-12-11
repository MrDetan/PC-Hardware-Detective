Set WshShell = CreateObject("WScript.Shell")
WshShell.Run chr(34) & WshShell.CurrentDirectory & "\Iniciar Hardware Detective.bat" & chr(34), 0
Set WshShell = Nothing
