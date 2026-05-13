param(
  [int]$Port = 4173
)

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RunId = Get-Date -Format "yyyyMMdd-HHmmss"
$LogRoot = Join-Path $Root "logs"
$RunLogDir = Join-Path $LogRoot "run"
$FrontLogDir = Join-Path $LogRoot "front"
$BackendLogDir = Join-Path $LogRoot "backend"
$DbLogDir = Join-Path $LogRoot "db"
$DataDir = Join-Path $Root "data"
$SeedDir = Join-Path $DataDir "seed"
$ExportDir = Join-Path $DataDir "exports"
$RuntimeDir = Join-Path $Root ".runtime"
$PortableNodeDir = Join-Path $RuntimeDir "node"

New-Item -ItemType Directory -Force -Path $RunLogDir, $FrontLogDir, $BackendLogDir, $DbLogDir, $DataDir, $SeedDir, $ExportDir, $RuntimeDir | Out-Null

$RunLog = Join-Path $RunLogDir "run-$RunId.log"
$BackendLog = Join-Path $BackendLogDir "backend-$RunId.log"
$DbLog = Join-Path $DbLogDir "sqlite-$RunId.log"

function Write-RunLog {
  param([string]$Message)
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
  $line | Tee-Object -FilePath $RunLog -Append
}

function Resolve-NodePath {
  if ($env:NODE_EXE -and (Test-Path -LiteralPath $env:NODE_EXE)) {
    return $env:NODE_EXE
  }

  $fromPath = Get-Command node -ErrorAction SilentlyContinue
  if ($fromPath) {
    return $fromPath.Source
  }

  $candidateRoots = @(
    $env:LOCALAPPDATA,
    $env:ProgramFiles,
    ${env:ProgramFiles(x86)},
    $env:USERPROFILE,
    $Root
  ) | Where-Object { $_ }

  $candidatePaths = @(
    (Join-Path $env:LOCALAPPDATA "OpenAI\Codex\bin\node.exe"),
    (Join-Path $env:ProgramFiles "nodejs\node.exe"),
    $(if (${env:ProgramFiles(x86)}) { Join-Path ${env:ProgramFiles(x86)} "nodejs\node.exe" }),
    (Join-Path $env:USERPROFILE "AppData\Local\Programs\nodejs\node.exe"),
    (Join-Path $env:USERPROFILE "scoop\apps\nodejs\current\node.exe"),
    (Join-Path $env:USERPROFILE "scoop\apps\nodejs-lts\current\node.exe")
  )

  foreach ($candidateRoot in $candidateRoots) {
    $candidatePaths += Get-ChildItem -LiteralPath $candidateRoot -Filter node.exe -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match "\\node" -or $_.FullName -match "\\OpenAI\\Codex\\bin\\node.exe" } |
      Select-Object -First 5 -ExpandProperty FullName
  }

  foreach ($candidate in $candidatePaths) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
      return $candidate
    }
  }

  return $null
}

function Install-NodeRuntime {
  Write-RunLog "Node.js was not found. Attempting automatic Node.js installation."

  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if ($winget) {
    Write-RunLog "Trying winget user-scope install: OpenJS.NodeJS.LTS"
    try {
      & $winget.Source install OpenJS.NodeJS.LTS --scope user --silent --accept-package-agreements --accept-source-agreements | Tee-Object -FilePath $RunLog -Append
      $installedNode = Resolve-NodePath
      if ($installedNode) {
        Write-RunLog "Node.js installed by winget: $installedNode"
        return $installedNode
      }
    } catch {
      Write-RunLog "winget install failed: $($_.Exception.Message)"
    }
  } else {
    Write-RunLog "winget was not found. Skipping winget install."
  }

  Write-RunLog "Trying portable Node.js install under webapp/.runtime/node."
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

    if (-not (Test-Path -LiteralPath $PortableNodeDir)) {
      New-Item -ItemType Directory -Force -Path $PortableNodeDir | Out-Null
    }

    $arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
    $indexUrl = "https://nodejs.org/dist/index.json"
    $versions = Invoke-RestMethod -UseBasicParsing -Uri $indexUrl
    $selected = $versions |
      Where-Object { $_.lts -and ($_.files -contains "win-$arch-zip") } |
      Select-Object -First 1

    if (-not $selected) {
      $selected = $versions |
        Where-Object { $_.files -contains "win-$arch-zip" } |
        Select-Object -First 1
    }

    if (-not $selected) {
      throw "No downloadable Windows Node.js zip was found for architecture $arch."
    }

    $version = $selected.version
    $zipName = "node-$version-win-$arch.zip"
    $downloadUrl = "https://nodejs.org/dist/$version/$zipName"
    $zipPath = Join-Path $RuntimeDir $zipName

    Write-RunLog "Downloading portable Node.js: $downloadUrl"
    Invoke-WebRequest -UseBasicParsing -Uri $downloadUrl -OutFile $zipPath

    Write-RunLog "Extracting portable Node.js to $PortableNodeDir"
    Expand-Archive -LiteralPath $zipPath -DestinationPath $PortableNodeDir -Force

    $portableNode = Get-ChildItem -LiteralPath $PortableNodeDir -Filter node.exe -Recurse -ErrorAction SilentlyContinue |
      Select-Object -First 1 -ExpandProperty FullName

    if ($portableNode -and (Test-Path -LiteralPath $portableNode)) {
      Write-RunLog "Portable Node.js is ready: $portableNode"
      return $portableNode
    }

    throw "Portable Node.js extraction completed, but node.exe was not found."
  } catch {
    Write-RunLog "Portable Node.js install failed: $($_.Exception.Message)"
  }

  return $null
}

Write-RunLog "JobA!+ local runner started."
Write-RunLog "Root: $Root"

$NodePath = Resolve-NodePath
if (-not $NodePath) {
  $NodePath = Install-NodeRuntime
  if (-not $NodePath) {
    Write-RunLog "Node.js automatic installation failed."
    Write-RunLog "Install Node.js 20+ manually or set NODE_EXE to the full node.exe path, then rerun this script."
    exit 1
  }
}

Write-RunLog "Node.js: $NodePath"

$EnvFile = Join-Path $Root ".env"
$EnvExample = Join-Path $Root ".env.example"
if (-not (Test-Path $EnvFile) -and (Test-Path $EnvExample)) {
  Copy-Item -LiteralPath $EnvExample -Destination $EnvFile
  Write-RunLog ".env was created from .env.example."
}

$SchemaPath = Join-Path $Root "backend\src\db\schema.sql"
$DbPath = Join-Path $DataDir "jobaplus.sqlite"
if (-not (Test-Path $DbPath)) {
  New-Item -ItemType File -Force -Path $DbPath | Out-Null
  "SQLite target file prepared at $DbPath. Apply schema from $SchemaPath with the backend DB adapter when dependencies are installed." | Set-Content -Encoding UTF8 -Path $DbLog
  Write-RunLog "SQLite target file prepared: $DbPath"
}

$StorePath = Join-Path $DataDir "local-store.json"
if (-not (Test-Path $StorePath)) {
  Copy-Item -LiteralPath (Join-Path $Root "backend\src\data\local-store.seed.json") -Destination $StorePath
  Write-RunLog "Local preview store created: $StorePath"
}

$NpmCommand = Get-Command npm -ErrorAction SilentlyContinue
if ($NpmCommand) {
  Write-RunLog "npm detected: $($NpmCommand.Source)"
  Write-RunLog "Starting dependency-free preview server for immediate screen review. Use npm scripts when dependencies are installed."
} else {
  Write-RunLog "npm was not found. Starting dependency-free preview server."
}

$ServerScript = Join-Path $Root "backend\src\dev-preview-server.mjs"
Write-RunLog "Preview URL: http://127.0.0.1:$Port"
Write-RunLog "Backend log: $BackendLog"

$previousNodeNoWarnings = $env:NODE_NO_WARNINGS
$env:NODE_NO_WARNINGS = "1"

try {
  & $NodePath $ServerScript --port $Port --root $Root *> $BackendLog
} finally {
  if ($null -eq $previousNodeNoWarnings) {
    Remove-Item Env:NODE_NO_WARNINGS -ErrorAction SilentlyContinue
  } else {
    $env:NODE_NO_WARNINGS = $previousNodeNoWarnings
  }
}
