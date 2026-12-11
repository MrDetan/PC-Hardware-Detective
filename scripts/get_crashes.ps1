[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Get-ShutdownRawData {
    $results = @{
        "shutdownEvents" = @()
        "preCrashLogs" = @()
    }

    # 1. Query System Log for 6008 and 41
    try {
        $events6008 = Get-WinEvent -FilterHashtable @{LogName='System'; Id=6008} -MaxEvents 15 -ErrorAction SilentlyContinue
        foreach ($e in $events6008) {
            $results["shutdownEvents"] += [pscustomobject]@{
                Time = $e.TimeCreated.ToString("yyyy-MM-dd HH:mm:ss")
                Type = "UnexpectedShutdown"
                Source = "EventLog"
                Id = 6008
                Message = $e.Message.Trim()
                BugcheckCode = 0
            }
        }
    } catch {}

    try {
        $events41 = Get-WinEvent -FilterHashtable @{LogName='System'; Id=41} -MaxEvents 15 -ErrorAction SilentlyContinue
        foreach ($e in $events41) {
            $xml = [xml]$e.ToXml()
            $bugcheckCode = "0"
            $param1 = ""
            $param2 = ""
            $param3 = ""
            $param4 = ""
            foreach ($dataItem in $xml.Event.EventData.Data) {
                if ($dataItem.Name -eq "BugcheckCode") { $bugcheckCode = $dataItem.'#text' }
                if ($dataItem.Name -eq "BugcheckParameter1") { $param1 = $dataItem.'#text' }
                if ($dataItem.Name -eq "BugcheckParameter2") { $param2 = $dataItem.'#text' }
                if ($dataItem.Name -eq "BugcheckParameter3") { $param3 = $dataItem.'#text' }
                if ($dataItem.Name -eq "BugcheckParameter4") { $param4 = $dataItem.'#text' }
            }

            $bCodeInt = 0
            if ($bugcheckCode) {
                try { $bCodeInt = [Convert]::ToInt64($bugcheckCode) } catch {}
            }

            $results["shutdownEvents"] += [pscustomobject]@{
                Time = $e.TimeCreated.ToString("yyyy-MM-dd HH:mm:ss")
                Type = "KernelPower"
                Source = "Kernel-Power"
                Id = 41
                BugcheckCode = $bCodeInt
                BugcheckParameter1 = $param1
                BugcheckParameter2 = $param2
                BugcheckParameter3 = $param3
                BugcheckParameter4 = $param4
                Message = $e.Message.Trim()
            }
        }
    } catch {}

    # Sort descending
    $sorted = $results["shutdownEvents"] | Sort-Object -Property Time -Descending
    $results["shutdownEvents"] = $sorted

    if ($sorted.Count -gt 0) {
        $latest = $sorted[0]
        $crashTime = [DateTime]::Parse($latest.Time)
        $startTime = $crashTime.AddMinutes(-15)
        $endTime = $crashTime.AddMinutes(2)

        try {
            $related = Get-WinEvent -FilterHashtable @{
                LogName = 'System'
                Level = 1, 2, 3
                StartTime = $startTime
                EndTime = $endTime
            } -MaxEvents 20 -ErrorAction SilentlyContinue

            foreach ($r in $related) {
                if ($r.Id -ne 41 -and $r.Id -ne 6008) {
                    $results["preCrashLogs"] += @{
                        "time" = $r.TimeCreated.ToString("yyyy-MM-dd HH:mm:ss")
                        "source" = $r.ProviderName
                        "id" = $r.Id
                        "level" = $r.LevelDisplayName
                        "message" = $r.Message.Trim()
                    }
                }
            }
        } catch {}
    }

    return $results
}

$raw = Get-ShutdownRawData
$raw | ConvertTo-Json -Depth 5
