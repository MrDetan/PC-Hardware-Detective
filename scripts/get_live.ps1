$cpu = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor | Where-Object { $_.Name -eq '_Total' }).PercentProcessorTime
$os = Get-CimInstance Win32_OperatingSystem
$usedMem = $os.TotalVisibleMemorySize - $os.FreePhysicalMemory
$memPercent = [math]::Round(($usedMem / $os.TotalVisibleMemorySize) * 100, 1)

$gpuEngines = Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction SilentlyContinue
$gpuUtil = 0
if ($gpuEngines) {
    $sum = ($gpuEngines | Measure-Object -Property UtilizationPercentage -Sum).Sum
    $gpuUtil = [math]::Min(100, [math]::Round($sum, 1))
}

$activeProcs = Get-Process | Sort-Object -Property CPU -Descending | Select-Object -First 5 -Property ProcessName, @{N='MemoryMB'; E={[math]::Round($_.WorkingSet64 / 1MB, 1)}}

@{
    cpuPercent = $cpu
    ramPercent = $memPercent
    usedRamGB = [math]::Round($usedMem / 1MB, 2)
    totalRamGB = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)
    gpuPercent = $gpuUtil
    topProcesses = $activeProcs
} | ConvertTo-Json -Depth 3
