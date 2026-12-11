Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 64, 64
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)

# Dark shield background
$brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 15, 23, 42))
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 56, 189, 248)), 4
$points = @(
    (New-Object System.Drawing.Point 32, 4),
    (New-Object System.Drawing.Point 58, 14),
    (New-Object System.Drawing.Point 58, 38),
    (New-Object System.Drawing.Point 32, 60),
    (New-Object System.Drawing.Point 6, 38),
    (New-Object System.Drawing.Point 6, 14)
)
$g.FillPolygon($brush, $points)
$g.DrawPolygon($pen, $points)

# Red telemetry pulse line
$pulsePen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 244, 63, 94)), 3
$pulsePoints = @(
    (New-Object System.Drawing.Point 14, 32),
    (New-Object System.Drawing.Point 24, 32),
    (New-Object System.Drawing.Point 28, 20),
    (New-Object System.Drawing.Point 34, 44),
    (New-Object System.Drawing.Point 40, 32),
    (New-Object System.Drawing.Point 50, 32)
)
$g.DrawLines($pulsePen, $pulsePoints)
$g.Dispose()

$hIcon = $bmp.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hIcon)
$outPath = Join-Path $PSScriptRoot "app.ico"
$fs = New-Object System.IO.FileStream $outPath, ([System.IO.FileMode]::Create)
$icon.Save($fs)
$fs.Close()
$bmp.Dispose()
Write-Host "Icon created at: $outPath"
