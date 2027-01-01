import script from './save-export.ps1?raw';

/** The commands for saving an export every week. Windows PowerShell runs them all. */

export const installModule = 'Install-Module Microsoft.Graph.Authentication -Scope CurrentUser';

/** The private key can't be copied off the computer, which is stricter than Microsoft's example. */
export const makeCertificate = `$folder = New-Item -ItemType Directory -Force "$HOME\\ca-exports"
$cert = New-SelfSignedCertificate -Subject 'CN=CA policy export' -CertStoreLocation Cert:\\CurrentUser\\My -KeyExportPolicy NonExportable -KeySpec Signature -KeyLength 2048 -KeyAlgorithm RSA -HashAlgorithm SHA256
Export-Certificate -Cert $cert -FilePath "$folder\\ca-export.cer"
$cert.Thumbprint`;

export const saveExport = script;

export const runOnce = 'powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "$HOME\\ca-exports\\Save-PolicyExport.ps1"';

export const schedule = `$action = New-ScheduledTaskAction -Execute powershell.exe -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File \`"$HOME\\ca-exports\\Save-PolicyExport.ps1\`""
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At 9am
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries
Register-ScheduledTask -TaskName 'Save Conditional Access export' -Action $action -Trigger $trigger -Settings $settings
Start-ScheduledTask -TaskName 'Save Conditional Access export'`;
