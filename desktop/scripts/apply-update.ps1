param(
  [Parameter(Mandatory=$true)][string]$Archive,
  [Parameter(Mandatory=$true)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$ExpectedSha256,
  [Parameter(Mandatory=$true)][long]$ExpectedSize,
  [Parameter(Mandatory=$true)][string]$InstallDir,
  [Parameter(Mandatory=$true)][string]$StateDir,
  [Parameter(Mandatory=$true)][string]$Version,
  [Parameter(Mandatory=$true)][string]$ExecutableName,
  [int]$WaitPid = 0
)
$ErrorActionPreference='Stop'
if($WaitPid -gt 0){ try { Wait-Process -Id $WaitPid -Timeout 90 -ErrorAction Stop } catch {} }
# Verify after waiting for the browser process. Read and extract from the same
# held stream; do not re-open the archive path after checking its digest.
$stage=$null
try {
  $stream=[IO.File]::Open($Archive,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
  try {
    if($ExpectedSize -lt 0 -or $stream.Length -ne $ExpectedSize){throw 'Update archive size mismatch.'}
    $hasher=[Security.Cryptography.SHA256]::Create()
    try {$actual=([BitConverter]::ToString($hasher.ComputeHash($stream))).Replace('-','')}
    finally {$hasher.Dispose()}
    if($actual -ine $ExpectedSha256){throw 'Update archive SHA-256 mismatch.'}
    $stream.Position=0
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $updates=Join-Path $StateDir 'updates'; New-Item -ItemType Directory -Force -Path $updates | Out-Null
    $stage=Join-Path $updates ("stage-"+[Guid]::NewGuid().ToString('N'))
    $zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Read,$true)
    try {[IO.Compression.ZipFileExtensions]::ExtractToDirectory($zip,$stage)}
    finally {$zip.Dispose()}
  } finally {$stream.Dispose()}
  $exe=Get-ChildItem -LiteralPath $stage -Filter $ExecutableName -File -Recurse | Select-Object -First 1
  if(-not $exe){ throw "Verified archive did not contain $ExecutableName" }
  $payload=$exe.Directory.FullName
  $stamp=(Get-Date).ToString('yyyyMMdd-HHmmss'); $backup=Join-Path $updates ("backup-"+$stamp)
  if(Test-Path -LiteralPath $InstallDir){ Move-Item -LiteralPath $InstallDir -Destination $backup -Force }
  try {
    Move-Item -LiteralPath $payload -Destination $InstallDir -Force
    $newExe=Join-Path $InstallDir $ExecutableName
    if(-not (Test-Path -LiteralPath $newExe)){ throw "Updated executable is missing after install." }
    Start-Process -FilePath $newExe | Out-Null
  } catch {
    if(Test-Path -LiteralPath $InstallDir){Remove-Item $InstallDir -Recurse -Force -ErrorAction SilentlyContinue}
    if(Test-Path -LiteralPath $backup){Move-Item -LiteralPath $backup -Destination $InstallDir -Force}
    throw
  }
} finally { if($stage -and (Test-Path -LiteralPath $stage)){Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue} }
