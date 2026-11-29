param(
    [Parameter(Mandatory = $false)]
    [string]$TargetPath = (Get-Location).Path,
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$Target = [System.IO.Path]::GetFullPath($TargetPath)
if (-not (Test-Path -LiteralPath $Target -PathType Container)) {
    throw "Target directory does not exist: $Target"
}

$SkillSource = Join-Path $RepoRoot 'adapters/codex/skills/lx-congress'
$AgentsSource = Join-Path $RepoRoot 'dist/codex/lx-congress/codex-agents'
$RuntimeSource = Join-Path $RepoRoot 'core/runtime'
$KitSource = Join-Path $RepoRoot 'core'

if (-not (Test-Path $AgentsSource)) {
    throw 'Codex build output is missing. Run: node build.mjs --target codex'
}

$destinations = @(
    (Join-Path $Target '.agents/skills/lx-congress'),
    (Join-Path $Target '.codex/agents'),
    (Join-Path $Target '.lx-congress/runtime'),
    (Join-Path $Target '.lx-congress/kit')
)
foreach ($dest in $destinations) {
    if ((Test-Path $dest) -and -not $Force) {
        throw "Destination already exists: $dest. Use -Force to replace LX Congress managed files."
    }
}

New-Item -ItemType Directory -Force -Path $destinations | Out-Null
Copy-Item -Path (Join-Path $SkillSource '*') -Destination $destinations[0] -Recurse -Force
Copy-Item -Path (Join-Path $AgentsSource '*.toml') -Destination $destinations[1] -Force
Copy-Item -Path (Join-Path $RuntimeSource '*') -Destination $destinations[2] -Recurse -Force
Copy-Item -Path (Join-Path $KitSource 'shared/*') -Destination $destinations[3] -Recurse -Force
Copy-Item -Path (Join-Path $KitSource 'workflow/*') -Destination $destinations[3] -Recurse -Force
Copy-Item -Path (Join-Path $KitSource 'templates/*') -Destination $destinations[3] -Recurse -Force

Write-Host 'LX Congress Codex files installed:' -ForegroundColor Green
$destinations | ForEach-Object { Write-Host " - $_" }
Write-Host ''
Write-Host 'Codex discovers project skills under .agents/skills and custom agents under .codex/agents.'
Write-Host 'Ensure multi-agent is enabled and set [agents].max_concurrent_threads_per_session = 6 in .codex/config.toml if you want all six Authority agents to run concurrently.'
Write-Host 'Do not overwrite your existing .codex/config.toml; merge the setting manually.'
Write-Host 'Restart Codex, trust the project, then invoke $lx-congress.'
