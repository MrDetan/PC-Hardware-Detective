[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Get-HardwareReport {
    $report = @{}

    # CPU Info
    try {
        $cpus = Get-CimInstance Win32_Processor
        $cpu = $cpus[0]
        $report["cpu"] = @{
            "name" = $cpu.Name.Trim()
            "cores" = [int]$cpu.NumberOfCores
            "threads" = [int]$cpu.NumberOfLogicalProcessors
            "maxSpeedMhz" = [int]$cpu.MaxClockSpeed
            "socket" = $cpu.SocketDesignation
            "manufacturer" = $cpu.Manufacturer
            "l3CacheKb" = [int]$cpu.L3CacheSize
        }
    } catch {
        $report["cpu"] = @{ "error" = $_.Exception.Message }
    }

    # GPU Info
    try {
        $gpus = Get-CimInstance Win32_VideoController
        $gpuList = @()
        foreach ($g in $gpus) {
            $ramGb = [math]::Round([double]$g.AdapterRAM / 1GB, 2)
            $gpuList += @{
                "name" = $g.Name
                "driverVersion" = $g.DriverVersion
                "adapterRAM_GB" = $ramGb
                "resolution" = "$($g.CurrentHorizontalResolution) x $($g.CurrentVerticalResolution)"
                "refreshRateHz" = $g.CurrentRefreshRate
                "status" = $g.Status
            }
        }
        $report["gpus"] = $gpuList
    } catch {
        $report["gpus"] = @()
    }

    # RAM Info
    try {
        $rams = Get-CimInstance Win32_PhysicalMemory
        $ramList = @()
        $totalBytes = 0
        foreach ($r in $rams) {
            $totalBytes += [double]$r.Capacity
            $ramList += @{
                "slot" = $r.DeviceLocator
                "capacityGB" = [math]::Round([double]$r.Capacity / 1GB, 1)
                "speedMhz" = [int]$r.Speed
                "configuredSpeedMhz" = [int]$r.ConfiguredClockSpeed
                "manufacturer" = $r.Manufacturer
                "partNumber" = $r.PartNumber.Trim()
            }
        }
        $report["ram"] = @{
            "totalGB" = [math]::Round($totalBytes / 1GB, 2)
            "slotsUsed" = $ramList.Count
            "sticks" = $ramList
        }
    } catch {
        $report["ram"] = @{ "error" = $_.Exception.Message }
    }

    # Motherboard & BIOS
    try {
        $board = Get-CimInstance Win32_BaseBoard | Select-Object -First 1
        $bios = Get-CimInstance Win32_BIOS | Select-Object -First 1
        $report["motherboard"] = @{
            "manufacturer" = $board.Manufacturer
            "product" = $board.Product
            "version" = $board.Version
        }
        $report["bios"] = @{
            "version" = $bios.SMBIOSBIOSVersion
            "releaseDate" = if ($bios.ReleaseDate) { $bios.ReleaseDate.ToString("yyyy-MM-dd") } else { "N/A" }
        }
    } catch {
        $report["motherboard"] = @{}
        $report["bios"] = @{}
    }

    # Storage Info
    try {
        $disks = Get-CimInstance Win32_DiskDrive
        $diskList = @()
        foreach ($d in $disks) {
            $sizeGb = [math]::Round([double]$d.Size / 1GB, 1)
            $diskList += @{
                "model" = $d.Model
                "sizeGB" = $sizeGb
                "interfaceType" = $d.InterfaceType
                "mediaType" = $d.MediaType
                "status" = $d.Status
            }
        }
        $report["disks"] = $diskList

        # Logical partitions
        $volumes = Get-CimInstance Win32_LogicalDisk | Where-Object { $_.DriveType -eq 3 }
        $volList = @()
        foreach ($v in $volumes) {
            $volList += @{
                "driveLetter" = $v.DeviceID
                "freeGB" = [math]::Round([double]$v.FreeSpace / 1GB, 1)
                "totalGB" = [math]::Round([double]$v.Size / 1GB, 1)
                "percentFree" = if ($v.Size -gt 0) { [math]::Round(($v.FreeSpace / $v.Size) * 100, 1) } else { 0 }
                "fileSystem" = $v.FileSystem
            }
        }
        $report["volumes"] = $volList
    } catch {
        $report["disks"] = @()
        $report["volumes"] = @()
    }

    # OS Info
    try {
        $os = Get-CimInstance Win32_OperatingSystem
        $bootTime = $os.LastBootUpTime
        $uptime = (Get-Date) - $bootTime
        $report["os"] = @{
            "caption" = $os.Caption
            "version" = $os.Version
            "architecture" = $os.OSArchitecture
            "lastBootTime" = $bootTime.ToString("yyyy-MM-dd HH:mm:ss")
            "uptimeHours" = [math]::Round($uptime.TotalHours, 1)
            "freeRamGB" = [math]::Round([double]$os.FreePhysicalMemory / 1MB, 2)
            "totalRamGB" = [math]::Round([double]$os.TotalVisibleMemorySize / 1MB, 2)
        }
    } catch {
        $report["os"] = @{ "error" = $_.Exception.Message }
    }

    return $report
}

$data = Get-HardwareReport
$data | ConvertTo-Json -Depth 5
