$baseUrl = "http://127.0.0.1:8000"

$createBody = @{
  title           = "Login failing"
  description     = "Cannot sign in after reset"
  category        = "bug"
  requester_email = "user@example.com"
} | ConvertTo-Json

try {
  $created = Invoke-RestMethod -Method Post -Uri "$baseUrl/tickets" `
    -ContentType "application/json" -Body $createBody
} catch {
  $code = try { $_.Exception.Response.StatusCode.Value__ } catch { $null }
  Write-Host "POST failed ($code): $($_.ErrorDetails.Message)"
  exit 1
}

$created | Format-List
$ticketId = @($created.id, $created.name, $created.ticket_id) | Where-Object { $_ } | Select-Object -First 1
if (-not $ticketId) {
  Write-Host "Missing ID field. Keys: $($created.PSObject.Properties.Name -join ', ')"
  exit 1
}

Write-Host "--- GET filter ---"
Invoke-RestMethod -Uri "$baseUrl/tickets?status=Open&category=bug" | ConvertTo-Json -Depth 5

function Invoke-PatchCheck {
  param([string]$Label, [hashtable]$Payload)
  try {
    $res = Invoke-RestMethod -Method Patch -Uri "$baseUrl/tickets/$ticketId/status" `
      -ContentType "application/json" -Body ($Payload | ConvertTo-Json)
    Write-Host "$Label -> 200"
    $res | ConvertTo-Json -Depth 5
  } catch {
    $code = try { $_.Exception.Response.StatusCode.Value__ } catch { $null }
    Write-Host "$Label -> $code : $($_.ErrorDetails.Message)"
  }
}

Invoke-PatchCheck "Invalid jump Open -> Resolved (expect 409)" @{ status = "Resolved"; resolution_note = "Fixed" }
Invoke-PatchCheck "Open -> In Progress (expect 200)" @{ status = "In Progress" }
Invoke-PatchCheck "Blank note on Resolved (expect 422)" @{ status = "Resolved"; resolution_note = "   " }
Invoke-PatchCheck "Valid Resolved (expect 200)" @{ status = "Resolved"; resolution_note = "Cleared stale token" }
