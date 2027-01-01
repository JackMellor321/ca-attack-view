# Saves a dated copy of every Conditional Access policy, for comparing later.
# It signs in as an app with a certificate, so there's no password or secret in here.
$tenantId = 'YOUR-TENANT-ID'
$clientId = 'YOUR-CLIENT-ID'
$thumbprint = 'YOUR-CERTIFICATE-THUMBPRINT'
$folder = "$HOME\ca-exports"

$ErrorActionPreference = 'Stop'
$file = Join-Path $folder "ca-policies-$(Get-Date -Format 'yyyy-MM-dd-HHmmss').json"
$unchecked = "$file.part"

Connect-MgGraph -TenantId $tenantId -ClientId $clientId -CertificateThumbprint $thumbprint -ContextScope Process -NoWelcome
try {
    # Saves Graph's own response. ConvertTo-Json could cut it short.
    Invoke-MgGraphRequest -Method GET -Uri 'https://graph.microsoft.com/v1.0/identity/conditionalAccess/policies' -OutputFilePath $unchecked
}
finally {
    Disconnect-MgGraph | Out-Null
}

# A failed run never leaves a file that looks like a good export.
$export = Get-Content -Path $unchecked -Raw -Encoding UTF8 | ConvertFrom-Json
if ($null -eq $export.value) { throw "Graph didn't return a list of policies. See $unchecked" }
Move-Item -Path $unchecked -Destination $file -Force
Write-Output "Saved $(@($export.value).Count) policies to $file"
