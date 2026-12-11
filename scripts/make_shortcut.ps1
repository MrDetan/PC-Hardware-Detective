$wshShell = New-Object -ComObject WScript.Shell

# Shortcut in root folder
$targetPath = "C:\Users\detan\OneDrive\Escritorio\aa\PC-Hardware-Detective\HardwareDetective.exe"
$iconPath = "C:\Users\detan\OneDrive\Escritorio\aa\PC-Hardware-Detective\app.ico"
$shortcutPath = "C:\Users\detan\OneDrive\Escritorio\aa\PC Hardware Detective.lnk"

$shortcut = $wshShell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $targetPath
$shortcut.WorkingDirectory = "C:\Users\detan\OneDrive\Escritorio\aa\PC-Hardware-Detective"
$shortcut.IconLocation = $iconPath
$shortcut.Description = "Auditoría de Hardware y Diagnóstico de Apagados en Juegos"
$shortcut.Save()

Write-Host "Shortcut created at: $shortcutPath"
