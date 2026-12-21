$ErrorActionPreference = "Stop"

function Invoke-Git {
    param([string[]]$GitArguments)
    & git @GitArguments
    if ($LASTEXITCODE -ne 0) {
        throw "git $($GitArguments -join ' ') failed with exit code $LASTEXITCODE"
    }
}

function Invoke-CheckedCommand {
    param(
        [string]$Command,
        [string[]]$Arguments
    )
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Command $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
    }
}

$repoRoot = (& git rev-parse --show-toplevel).Trim()
if ($LASTEXITCODE -ne 0) { throw "Run this command from inside the repository." }
Set-Location $repoRoot

$currentBranch = (& git branch --show-current).Trim()
if ($currentBranch -ne "dev") {
    throw "Switch to dev before deploying. Current branch is '$currentBranch'."
}

$worktreeStatus = & git status --porcelain
if ($LASTEXITCODE -ne 0) { throw "Could not inspect the working tree." }
if ($worktreeStatus) {
    throw "Commit or stash your dev changes before deploying. The working tree must be clean."
}

$devCommit = (& git rev-parse dev).Trim()
Invoke-Git -GitArguments @("fetch", "origin", "main", "dev")

$remoteDev = (& git rev-parse origin/dev).Trim()
if ($LASTEXITCODE -ne 0) { throw "Could not resolve origin/dev." }
& git merge-base --is-ancestor $remoteDev $devCommit
if ($LASTEXITCODE -ne 0) {
    throw "Local dev does not include origin/dev. Push or reconcile dev before deploying."
}

$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("turbovice-deploy-" + [guid]::NewGuid().ToString("N"))
$worktreeAdded = $false
try {
    Invoke-Git -GitArguments @("worktree", "add", "--detach", $tempRoot, "origin/main")
    $worktreeAdded = $true
    Set-Location $tempRoot

    # dev is the source of truth: on overlap, keep dev's version of a file.
    Invoke-Git -GitArguments @("merge", "--no-ff", "-X", "theirs", $devCommit, "-m", "Deploy dev to production")
    if ($env:TURBOVICE_SKIP_TESTS -eq "1") {
        Write-Host "WARNING: skipping tests because TURBOVICE_SKIP_TESTS=1."
    } else {
        # A new worktree has no node_modules, even if the developer checkout does.
        Invoke-CheckedCommand -Command "bun" -Arguments @("install", "--frozen-lockfile")
        # accounts.test.js may wipe the opt-in test database. Never inherit it on deploy.
        if ($env:TEST_DATABASE_URL) {
            throw "Unset TEST_DATABASE_URL before deploying. Release tests must use isolated databases."
        }
        Invoke-CheckedCommand -Command "bun" -Arguments @("test", "server/test")
    }

    Invoke-Git -GitArguments @("push", "origin", "HEAD:main")
    $deployCommit = (& git rev-parse HEAD).Trim()

    $server = if ($env:TURBOVICE_DEPLOY_HOST) { $env:TURBOVICE_DEPLOY_HOST } else { "root@209.145.62.86" }
    $remoteDeploy = "cd /var/www/turbovice && git pull --ff-only origin main && test `$(git rev-parse HEAD) = $deployCommit && bun install --production --frozen-lockfile && systemctl restart turbovice && systemctl is-active --quiet turbovice"
    Invoke-CheckedCommand -Command "ssh" -Arguments @($server, $remoteDeploy)

    $healthy = $false
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
        $releaseJson = & ssh $server "curl --fail --silent --max-time 5 http://127.0.0.1:3003/health >/dev/null && curl --fail --silent --max-time 5 http://127.0.0.1:3003/version"
        if ($LASTEXITCODE -eq 0 -and $releaseJson) {
            $release = $null
            try { $release = $releaseJson | ConvertFrom-Json } catch {}
            if ($release.commit -eq $deployCommit) {
                $healthy = $true
                break
            }
        }
        Start-Sleep -Seconds 2
    }
    if (-not $healthy) {
        throw "Production did not confirm a healthy running server at $deployCommit. Check /health, /version and journalctl -u turbovice."
    }

    Write-Host "Deployment complete. Commit $deployCommit is live."
}
finally {
    Set-Location $repoRoot
    if ($worktreeAdded) {
        & git worktree remove --force $tempRoot
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "Temporary deployment worktree cleanup failed at $tempRoot"
        }
    }
}
